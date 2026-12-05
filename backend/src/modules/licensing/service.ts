import { randomBytes } from 'node:crypto';
import type {
  CreateOrganizationRequest,
  FeatureItem,
  LicenceFeatureState,
  OrganizationDetail,
  OrganizationSummary,
  PaymentSummary,
  PlanItem,
  UpsertPlanRequest,
} from '@safe-path/shared';
import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import { generateSecret } from 'otplib';
import type { DbClient } from '../../db/client.js';
import {
  features,
  licenceFeatures,
  licences,
  organizations,
  payments,
  planFeatures,
  plans,
  services,
  staffUsers,
} from '../../db/schema.js';
import { encryptAes256Gcm, hashSecretArgon2id } from '../../lib/crypto.js';
import { writeAuditLog } from '../audit/service.js';

export class LicensingNotFoundError extends Error {}
export class LicensingConflictError extends Error {}
export class LicensingValidationError extends Error {}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function computeRenewalReminder(
  status: string,
  endsAt: Date | null,
  now: Date = new Date(),
): { daysRemaining: number | null; renewalReminder: 'none' | '60_days' | '30_days' | 'expired' } {
  if (!endsAt) {
    return { daysRemaining: null, renewalReminder: 'none' };
  }
  const diffDays = Math.ceil((endsAt.getTime() - now.getTime()) / MS_PER_DAY);
  if (status === 'expired' || diffDays <= 0) {
    return { daysRemaining: Math.max(0, diffDays), renewalReminder: 'expired' };
  }
  if (diffDays <= 30) {
    return { daysRemaining: diffDays, renewalReminder: '30_days' };
  }
  if (diffDays <= 60) {
    return { daysRemaining: diffDays, renewalReminder: '60_days' };
  }
  return { daysRemaining: diffDays, renewalReminder: 'none' };
}

export async function expireOverdueLicences(db: DbClient, now: Date = new Date()): Promise<number> {
  const updated = await db
    .update(licences)
    .set({ status: 'expired', updated_at: now })
    .where(and(eq(licences.status, 'active'), lt(licences.ends_at, now)))
    .returning({ id: licences.id, organization_id: licences.organization_id });

  for (const row of updated) {
    await writeAuditLog(db, {
      actorStaffId: null,
      action: 'licence.expired.auto',
      objectType: 'licence',
      objectId: row.id,
      details: { organizationId: row.organization_id },
      reason: 'Licence end date reached',
      at: now,
    });
  }
  return updated.length;
}

export async function hasFeature(
  db: DbClient,
  organizationId: string | null | undefined,
  featureKey: string,
  now: Date = new Date(),
): Promise<boolean> {
  if (!organizationId) {
    return false;
  }
  await expireOverdueLicences(db, now);

  const orgRows = await db
    .select({ status: organizations.status })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!orgRows[0] || orgRows[0].status !== 'active') {
    return false;
  }

  const licRows = await db
    .select()
    .from(licences)
    .where(eq(licences.organization_id, organizationId))
    .orderBy(desc(licences.updated_at))
    .limit(1);
  const lic = licRows[0];
  if (!lic || lic.status !== 'active') {
    return false;
  }
  if (lic.ends_at && lic.ends_at.getTime() <= now.getTime()) {
    return false;
  }

  const featRows = await db
    .select({ enabled: licenceFeatures.enabled })
    .from(licenceFeatures)
    .innerJoin(features, eq(licenceFeatures.feature_id, features.id))
    .where(and(eq(licenceFeatures.licence_id, lic.id), eq(features.key, featureKey)))
    .limit(1);

  return featRows[0]?.enabled === true;
}

export async function activateLicenceForPlan(
  db: DbClient,
  params: {
    organizationId: string;
    planId: string;
    actorStaffId: string | null;
    reason: string;
    now?: Date;
  },
): Promise<string> {
  const now = params.now ?? new Date();
  const endsAt = new Date(now.getTime() + 365 * MS_PER_DAY);

  const existingLic = await db
    .select()
    .from(licences)
    .where(eq(licences.organization_id, params.organizationId))
    .orderBy(desc(licences.updated_at))
    .limit(1);

  let licenceId = existingLic[0]?.id;
  if (licenceId) {
    await db
      .update(licences)
      .set({
        plan_id: params.planId,
        status: 'active',
        starts_at: now,
        ends_at: endsAt,
        updated_at: now,
      })
      .where(eq(licences.id, licenceId));
  } else {
    const [inserted] = await db
      .insert(licences)
      .values({
        organization_id: params.organizationId,
        plan_id: params.planId,
        status: 'active',
        starts_at: now,
        ends_at: endsAt,
      })
      .returning({ id: licences.id });
    licenceId = inserted!.id;
  }

  const allFeatures = await db.select().from(features);
  const pFeatures = await db
    .select({ feature_id: planFeatures.feature_id })
    .from(planFeatures)
    .where(eq(planFeatures.plan_id, params.planId));
  const enabledIds = new Set(pFeatures.map((pf) => pf.feature_id));

  for (const feat of allFeatures) {
    const enabled = enabledIds.has(feat.id);
    await db
      .insert(licenceFeatures)
      .values({
        licence_id: licenceId,
        feature_id: feat.id,
        enabled,
        source: 'plan',
        reason: params.reason,
        changed_by: params.actorStaffId,
        updated_at: now,
      })
      .onConflictDoUpdate({
        target: [licenceFeatures.licence_id, licenceFeatures.feature_id],
        set: {
          enabled,
          source: 'plan',
          reason: params.reason,
          changed_by: params.actorStaffId,
          updated_at: now,
        },
      });
  }

  await writeAuditLog(db, {
    actorStaffId: params.actorStaffId,
    action: 'licence.activated',
    objectType: 'licence',
    objectId: licenceId,
    details: { organizationId: params.organizationId, planId: params.planId },
    reason: params.reason,
    at: now,
  });

  return licenceId;
}

export async function listPlansAndFeatures(
  db: DbClient,
): Promise<{ plans: PlanItem[]; features: FeatureItem[] }> {
  const [planRows, featureRows, pfRows] = await Promise.all([
    db.select().from(plans).orderBy(plans.yearly_price_etb),
    db.select().from(features).orderBy(features.key),
    db.select().from(planFeatures),
  ]);

  const featureKeyById = new Map(featureRows.map((f) => [f.id, f.key]));
  const keysByPlan = new Map<string, string[]>();
  for (const pf of pfRows) {
    const fKey = featureKeyById.get(pf.feature_id);
    if (!fKey) continue;
    const list = keysByPlan.get(pf.plan_id) ?? [];
    list.push(fKey);
    keysByPlan.set(pf.plan_id, list);
  }

  return {
    plans: planRows.map((p) => ({
      id: p.id,
      key: p.key,
      name: p.name,
      yearlyPriceEtb: p.yearly_price_etb,
      active: p.active,
      featureKeys: keysByPlan.get(p.id) ?? [],
    })),
    features: featureRows.map((f) => ({
      id: f.id,
      key: f.key,
      name: f.name,
      description: f.description,
    })),
  };
}

export async function upsertPlanAdmin(
  db: DbClient,
  actorStaffId: string,
  input: UpsertPlanRequest,
): Promise<PlanItem> {
  const featureRows = await db
    .select()
    .from(features)
    .where(inArray(features.key, input.featureKeys));
  if (featureRows.length !== input.featureKeys.length) {
    throw new LicensingValidationError('One or more feature keys do not exist.');
  }

  const existing = await db.select().from(plans).where(eq(plans.key, input.key)).limit(1);
  let planId = existing[0]?.id;
  if (planId) {
    await db
      .update(plans)
      .set({
        name: input.name,
        yearly_price_etb: input.yearlyPriceEtb,
        active: input.active,
      })
      .where(eq(plans.id, planId));
    await db.delete(planFeatures).where(eq(planFeatures.plan_id, planId));
  } else {
    const [inserted] = await db
      .insert(plans)
      .values({
        key: input.key,
        name: input.name,
        yearly_price_etb: input.yearlyPriceEtb,
        active: input.active,
      })
      .returning({ id: plans.id });
    planId = inserted!.id;
  }

  for (const feat of featureRows) {
    await db.insert(planFeatures).values({ plan_id: planId, feature_id: feat.id });
  }

  await writeAuditLog(db, {
    actorStaffId,
    action: existing[0] ? 'admin.plan.updated' : 'admin.plan.created',
    objectType: 'plan',
    objectId: planId,
    details: {
      key: input.key,
      yearlyPriceEtb: input.yearlyPriceEtb,
      featureKeys: input.featureKeys,
    },
  });

  return {
    id: planId,
    key: input.key,
    name: input.name,
    yearlyPriceEtb: input.yearlyPriceEtb,
    active: input.active,
    featureKeys: input.featureKeys,
  };
}

export async function createOrganizationAdmin(
  db: DbClient,
  actorStaffId: string,
  input: CreateOrganizationRequest,
  appEncryptionKey: string,
): Promise<{
  organization: OrganizationSummary;
  temporaryPassword: string;
  totpSecret: string;
}> {
  const email = input.email.toLowerCase();
  const [existingOrg, existingUser] = await Promise.all([
    db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.email, email))
      .limit(1),
    db.select({ id: staffUsers.id }).from(staffUsers).where(eq(staffUsers.email, email)).limit(1),
  ]);
  if (existingOrg.length > 0 || existingUser.length > 0) {
    throw new LicensingConflictError(
      'An organization or staff account with this email already exists.',
    );
  }

  const planRows = await db.select().from(plans).where(eq(plans.key, input.planKey)).limit(1);
  const plan = planRows[0];
  if (!plan) {
    throw new LicensingValidationError(`Unknown plan key: ${input.planKey}`);
  }

  const svcRows = await db.select({ id: services.id }).from(services).limit(1);
  if (!svcRows[0]) {
    throw new LicensingValidationError('No base service record exists to attach org user.');
  }

  const temporaryPassword = `${randomBytes(6).toString('base64url')}A1!`;
  const passwordHash = await hashSecretArgon2id(temporaryPassword);
  const totpSecret = generateSecret();
  const totpSecretEnc = encryptAes256Gcm(totpSecret, appEncryptionKey);

  const [org] = await db
    .insert(organizations)
    .values({
      service_id: svcRows[0].id,
      name: input.name,
      type: input.type,
      region: input.region,
      contact_name: input.contactName,
      email,
      phone: input.phone,
      status: 'active',
    })
    .returning();

  await db.insert(staffUsers).values({
    service_id: svcRows[0].id,
    organization_id: org!.id,
    role: 'org_user',
    email,
    password_hash: passwordHash,
    totp_secret_enc: totpSecretEnc,
    must_change_password: true,
    active: true,
  });

  await db.insert(licences).values({
    organization_id: org!.id,
    plan_id: plan.id,
    status: 'none',
  });

  await writeAuditLog(db, {
    actorStaffId,
    action: 'admin.organization.created',
    objectType: 'organization',
    objectId: org!.id,
    details: { name: org!.name, email: org!.email, planKey: plan.key },
    reason: 'Admin registered new organization',
  });

  return {
    organization: {
      id: org!.id,
      name: org!.name,
      type: org!.type,
      region: org!.region,
      contactName: org!.contact_name,
      email: org!.email,
      phone: org!.phone,
      status: 'active',
      licenceStatus: 'none',
      planName: plan.name,
      endsAt: null,
      createdAt: org!.created_at.toISOString(),
    },
    temporaryPassword,
    totpSecret,
  };
}

export async function listOrganizationsAdmin(db: DbClient): Promise<OrganizationSummary[]> {
  await expireOverdueLicences(db);

  const [orgRows, licRows, planRows] = await Promise.all([
    db.select().from(organizations).orderBy(desc(organizations.created_at)),
    db.select().from(licences).orderBy(desc(licences.updated_at)),
    db.select().from(plans),
  ]);

  const planById = new Map(planRows.map((p) => [p.id, p]));
  const latestLicByOrg = new Map<string, (typeof licRows)[number]>();
  for (const l of licRows) {
    if (!latestLicByOrg.has(l.organization_id)) {
      latestLicByOrg.set(l.organization_id, l);
    }
  }

  return orgRows.map((o) => {
    const lic = latestLicByOrg.get(o.id);
    const plan = lic ? planById.get(lic.plan_id) : undefined;
    return {
      id: o.id,
      name: o.name,
      type: o.type,
      region: o.region,
      contactName: o.contact_name,
      email: o.email,
      phone: o.phone,
      status: o.status as 'active' | 'suspended',
      licenceStatus: (lic?.status ?? 'none') as OrganizationSummary['licenceStatus'],
      planName: plan?.name ?? null,
      endsAt: lic?.ends_at ? lic.ends_at.toISOString() : null,
      createdAt: o.created_at.toISOString(),
    };
  });
}

export async function getOrganizationDetail(
  db: DbClient,
  organizationId: string,
): Promise<OrganizationDetail> {
  const now = new Date();
  await expireOverdueLicences(db, now);

  const orgRows = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  const org = orgRows[0];
  if (!org) {
    throw new LicensingNotFoundError('Organization not found');
  }

  const [licRows, allFeatures, allPlans, paymentRows, verifierRows] = await Promise.all([
    db
      .select()
      .from(licences)
      .where(eq(licences.organization_id, organizationId))
      .orderBy(desc(licences.updated_at))
      .limit(1),
    db.select().from(features).orderBy(features.key),
    db.select().from(plans),
    db
      .select()
      .from(payments)
      .where(eq(payments.organization_id, organizationId))
      .orderBy(desc(payments.created_at)),
    db.select({ id: staffUsers.id, email: staffUsers.email }).from(staffUsers),
  ]);

  const planById = new Map(allPlans.map((p) => [p.id, p]));
  const verifierById = new Map(verifierRows.map((u) => [u.id, u.email]));
  const lic = licRows[0];
  const plan = lic ? planById.get(lic.plan_id) : undefined;

  let featureStates: LicenceFeatureState[] = allFeatures.map((f) => ({
    key: f.key,
    name: f.name,
    description: f.description,
    enabled: false,
    source: 'plan',
    reason: null,
  }));

  if (lic) {
    const lfRows = await db
      .select()
      .from(licenceFeatures)
      .where(eq(licenceFeatures.licence_id, lic.id));
    const lfByFeatureId = new Map(lfRows.map((lf) => [lf.feature_id, lf]));
    const isLicActive = lic.status === 'active' && org.status === 'active';
    featureStates = allFeatures.map((f) => {
      const lf = lfByFeatureId.get(f.id);
      return {
        key: f.key,
        name: f.name,
        description: f.description,
        enabled: isLicActive && Boolean(lf?.enabled),
        source: (lf?.source ?? 'plan') as 'plan' | 'manual',
        reason: lf?.reason ?? null,
      };
    });
  }

  const reminder = computeRenewalReminder(lic?.status ?? 'none', lic?.ends_at ?? null, now);

  const mappedPayments: PaymentSummary[] = paymentRows.map((p) => ({
    id: p.id,
    organizationId: p.organization_id,
    organizationName: org.name,
    planId: p.plan_id,
    planName: planById.get(p.plan_id)?.name ?? 'Plan',
    amountEtb: p.amount_etb,
    method: p.method as PaymentSummary['method'],
    providerReference: p.provider_reference,
    status: p.status as PaymentSummary['status'],
    hasReceipt: Boolean(p.receipt_path),
    transactionNumber: p.transaction_number,
    transferDate: p.transfer_date,
    verifiedByEmail: p.verified_by ? (verifierById.get(p.verified_by) ?? null) : null,
    verifiedAt: p.verified_at ? p.verified_at.toISOString() : null,
    rejectionReason: p.rejection_reason,
    createdAt: p.created_at.toISOString(),
  }));

  return {
    organization: {
      id: org.id,
      name: org.name,
      type: org.type,
      region: org.region,
      contactName: org.contact_name,
      email: org.email,
      phone: org.phone,
      status: org.status as 'active' | 'suspended',
      licenceStatus: (lic?.status ?? 'none') as OrganizationSummary['licenceStatus'],
      planName: plan?.name ?? null,
      endsAt: lic?.ends_at ? lic.ends_at.toISOString() : null,
      createdAt: org.created_at.toISOString(),
    },
    licence:
      lic && plan
        ? {
            id: lic.id,
            planId: plan.id,
            planKey: plan.key,
            planName: plan.name,
            yearlyPriceEtb: plan.yearly_price_etb,
            status: lic.status as OrganizationSummary['licenceStatus'],
            startsAt: lic.starts_at ? lic.starts_at.toISOString() : null,
            endsAt: lic.ends_at ? lic.ends_at.toISOString() : null,
            daysRemaining: reminder.daysRemaining,
            renewalReminder: reminder.renewalReminder,
          }
        : null,
    features: featureStates,
    payments: mappedPayments,
  };
}

export async function toggleOrganizationStatusAdmin(
  db: DbClient,
  actorStaffId: string,
  organizationId: string,
  status: 'active' | 'suspended',
  reason: string,
): Promise<void> {
  const now = new Date();
  const updated = await db
    .update(organizations)
    .set({ status, updated_at: now })
    .where(eq(organizations.id, organizationId))
    .returning({ id: organizations.id });
  if (!updated[0]) {
    throw new LicensingNotFoundError('Organization not found');
  }

  await db
    .update(licences)
    .set({ status: status === 'suspended' ? 'suspended' : 'active', updated_at: now })
    .where(
      and(
        eq(licences.organization_id, organizationId),
        inArray(licences.status, ['active', 'suspended']),
      ),
    );

  await writeAuditLog(db, {
    actorStaffId,
    action:
      status === 'suspended' ? 'admin.organization.suspended' : 'admin.organization.reactivated',
    objectType: 'organization',
    objectId: organizationId,
    reason,
    at: now,
  });
}

export async function extendLicenceAdmin(
  db: DbClient,
  actorStaffId: string,
  organizationId: string,
  days: number,
  reason: string,
): Promise<Date> {
  const now = new Date();
  const licRows = await db
    .select()
    .from(licences)
    .where(eq(licences.organization_id, organizationId))
    .orderBy(desc(licences.updated_at))
    .limit(1);
  const lic = licRows[0];
  if (!lic) {
    throw new LicensingNotFoundError('Licence not found');
  }
  const base = lic.ends_at && lic.ends_at.getTime() > now.getTime() ? lic.ends_at : now;
  const nextEndsAt = new Date(base.getTime() + days * MS_PER_DAY);

  await db
    .update(licences)
    .set({
      status: 'active',
      starts_at: lic.starts_at ?? now,
      ends_at: nextEndsAt,
      updated_at: now,
    })
    .where(eq(licences.id, lic.id));

  await writeAuditLog(db, {
    actorStaffId,
    action: 'admin.licence.extended',
    objectType: 'licence',
    objectId: lic.id,
    details: { organizationId, days, nextEndsAt: nextEndsAt.toISOString() },
    reason,
    at: now,
  });

  return nextEndsAt;
}

export async function toggleLicenceFeatureAdmin(
  db: DbClient,
  actorStaffId: string,
  organizationId: string,
  featureKey: string,
  enabled: boolean,
  reason: string,
): Promise<void> {
  const now = new Date();
  const [licRows, featRows] = await Promise.all([
    db
      .select()
      .from(licences)
      .where(eq(licences.organization_id, organizationId))
      .orderBy(desc(licences.updated_at))
      .limit(1),
    db.select().from(features).where(eq(features.key, featureKey)).limit(1),
  ]);

  const lic = licRows[0];
  const feat = featRows[0];
  if (!lic || !feat) {
    throw new LicensingNotFoundError('Licence or feature not found');
  }

  await db
    .insert(licenceFeatures)
    .values({
      licence_id: lic.id,
      feature_id: feat.id,
      enabled,
      source: 'manual',
      reason,
      changed_by: actorStaffId,
      updated_at: now,
    })
    .onConflictDoUpdate({
      target: [licenceFeatures.licence_id, licenceFeatures.feature_id],
      set: {
        enabled,
        source: 'manual',
        reason,
        changed_by: actorStaffId,
        updated_at: now,
      },
    });

  await writeAuditLog(db, {
    actorStaffId,
    action: enabled ? 'admin.feature.enabled' : 'admin.feature.disabled',
    objectType: 'licence_feature',
    objectId: `${lic.id}:${feat.key}`,
    details: { organizationId, featureKey, enabled },
    reason,
    at: now,
  });
}
