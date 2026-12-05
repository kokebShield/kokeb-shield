import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { generateSecret } from 'otplib';
import { encryptAes256Gcm, hashSecretArgon2id } from '../../lib/crypto.js';
import type { DbClient } from '../client.js';
import {
  bankAccounts,
  features,
  licenceFeatures,
  licences,
  organizations,
  planFeatures,
  plans,
  services,
  staffUsers,
} from '../schema.js';
import { assertSafeSeedEnvironment } from './index.js';

export const SEED_FEATURES = [
  {
    key: 'partner_portal',
    name: 'Partner Portal Access',
    description: 'Core Partner Portal workspace and MFA-protected organization dashboard.',
  },
  {
    key: 'referral_passport',
    name: 'Referral Passport Intake',
    description: 'Redeem consented 6-character Tell-once Passports and manage referrals.',
  },
  {
    key: 'live_capacity',
    name: 'Live Capacity Updates',
    description: 'Publish real-time shelter bed and clinical availability to the directory.',
  },
  {
    key: 'consultant_desk',
    name: 'Consultant Desk',
    description: 'Dedicated psychosocial and volunteer consultant coordination workspace.',
  },
  {
    key: 'evidence_vault',
    name: 'Evidence Vault Hash Verification',
    description: 'Verify local SHA-256 evidence integrity receipts without storing survivor files.',
  },
  {
    key: 'trend_export',
    name: 'Anonymized Trend Export',
    description: 'Export aggregated, zero-PII regional demand and service-gap reports.',
  },
] as const;

export const SEED_PLANS = [
  {
    key: 'starter',
    name: 'Starter Partner Plan',
    yearly_price_etb: 45000,
    featureKeys: ['partner_portal', 'referral_passport', 'live_capacity'],
  },
  {
    key: 'standard',
    name: 'Standard NGO Plan',
    yearly_price_etb: 131200,
    featureKeys: [
      'partner_portal',
      'referral_passport',
      'live_capacity',
      'consultant_desk',
      'evidence_vault',
      'trend_export',
    ],
  },
] as const;

export const SEED_BANK_ACCOUNTS = [
  {
    bank_name: 'Commercial Bank of Ethiopia (CBE)',
    account_name: 'Safe Path Platform (Synthetic Demo)',
    account_number: '1000-0000-0001-SYNTH',
    branch: 'Addis Ababa Main (Synthetic)',
  },
  {
    bank_name: 'Awash Bank',
    account_name: 'Safe Path Platform (Synthetic Demo)',
    account_number: '0132-0000-0002-SYNTH',
    branch: 'Bole Branch (Synthetic)',
  },
  {
    bank_name: 'Dashen Bank',
    account_name: 'Safe Path Platform (Synthetic Demo)',
    account_number: '5001-0000-0003-SYNTH',
    branch: 'Piassa Branch (Synthetic)',
  },
] as const;

export async function seedLicensingAndOrganizations(
  db: DbClient,
  appEncryptionKey: string,
): Promise<{
  featuresCount: number;
  plansCount: number;
  organizationsCount: number;
  adminEmail: string;
}> {
  assertSafeSeedEnvironment();

  // 1. Features
  const featureIdByKey = new Map<string, string>();
  for (const feat of SEED_FEATURES) {
    const existing = await db
      .select({ id: features.id })
      .from(features)
      .where(eq(features.key, feat.key))
      .limit(1);
    if (existing[0]) {
      featureIdByKey.set(feat.key, existing[0].id);
    } else {
      const [inserted] = await db.insert(features).values(feat).returning({ id: features.id });
      if (inserted) featureIdByKey.set(feat.key, inserted.id);
    }
  }

  // 2. Plans & Plan Features
  const planIdByKey = new Map<string, string>();
  for (const planSpec of SEED_PLANS) {
    const existing = await db
      .select({ id: plans.id })
      .from(plans)
      .where(eq(plans.key, planSpec.key))
      .limit(1);
    let planId = existing[0]?.id;
    if (!planId) {
      const [inserted] = await db
        .insert(plans)
        .values({
          key: planSpec.key,
          name: planSpec.name,
          yearly_price_etb: planSpec.yearly_price_etb,
          active: true,
        })
        .returning({ id: plans.id });
      planId = inserted?.id;
    }
    if (planId) {
      planIdByKey.set(planSpec.key, planId);
      for (const fKey of planSpec.featureKeys) {
        const fId = featureIdByKey.get(fKey);
        if (fId) {
          await db
            .insert(planFeatures)
            .values({ plan_id: planId, feature_id: fId })
            .onConflictDoNothing();
        }
      }
    }
  }

  // 3. Synthetic Bank Accounts
  const existingBanks = await db.select({ id: bankAccounts.id }).from(bankAccounts).limit(1);
  if (existingBanks.length === 0) {
    await db.insert(bankAccounts).values([...SEED_BANK_ACCOUNTS]);
  }

  // 4. Ensure 1 Platform Admin exists
  const adminEmail = 'platform-admin@synthetic.local';
  const existingAdmin = await db
    .select({ id: staffUsers.id })
    .from(staffUsers)
    .where(eq(staffUsers.email, adminEmail))
    .limit(1);
  if (existingAdmin.length === 0) {
    const svc = await db.select({ id: services.id }).from(services).limit(1);
    if (svc[0]) {
      const passwordHash = await hashSecretArgon2id(randomBytes(12).toString('base64url'));
      const totpSecretEnc = encryptAes256Gcm(generateSecret(), appEncryptionKey);
      await db.insert(staffUsers).values({
        email: adminEmail,
        role: 'admin',
        service_id: svc[0].id,
        password_hash: passwordHash,
        totp_secret_enc: totpSecretEnc,
        must_change_password: false,
      });
    }
  }

  // 5. Two Demo Organizations (one active Standard licence, one pending/none)
  const demoOrgs = [
    {
      name: 'Synthetic Women Shelter NGO (SYNTHETIC)',
      type: 'shelter_ngo',
      region: 'Addis Ababa',
      contact_name: 'Demo Coordinator',
      email: 'shelter-org@synthetic.local',
      phone: '+251-11-000-0101',
      planKey: 'standard',
      licenceStatus: 'active' as const,
    },
    {
      name: 'Synthetic Community Health Clinic (SYNTHETIC)',
      type: 'clinic',
      region: 'Oromia',
      contact_name: 'Demo Nurse Lead',
      email: 'clinic-org@synthetic.local',
      phone: '+251-11-000-0102',
      planKey: 'starter',
      licenceStatus: 'none' as const,
    },
  ];

  let organizationsCount = 0;
  for (const orgSpec of demoOrgs) {
    const existingOrg = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.email, orgSpec.email))
      .limit(1);
    let orgId = existingOrg[0]?.id;
    if (!orgId) {
      const svc = await db.select({ id: services.id }).from(services).limit(1);
      const [insertedOrg] = await db
        .insert(organizations)
        .values({
          service_id: svc[0]?.id ?? null,
          name: orgSpec.name,
          type: orgSpec.type,
          region: orgSpec.region,
          contact_name: orgSpec.contact_name,
          email: orgSpec.email,
          phone: orgSpec.phone,
          status: 'active',
        })
        .returning({ id: organizations.id });
      orgId = insertedOrg?.id;
      organizationsCount += 1;

      if (orgId) {
        const planId = planIdByKey.get(orgSpec.planKey);
        if (planId) {
          const now = new Date();
          const oneYear = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
          const [lic] = await db
            .insert(licences)
            .values({
              organization_id: orgId,
              plan_id: planId,
              status: orgSpec.licenceStatus,
              starts_at: orgSpec.licenceStatus === 'active' ? now : null,
              ends_at: orgSpec.licenceStatus === 'active' ? oneYear : null,
            })
            .returning({ id: licences.id });

          if (lic && orgSpec.licenceStatus === 'active') {
            const planSpec = SEED_PLANS.find((p) => p.key === orgSpec.planKey);
            for (const fKey of planSpec?.featureKeys ?? []) {
              const fId = featureIdByKey.get(fKey);
              if (fId) {
                await db.insert(licenceFeatures).values({
                  licence_id: lic.id,
                  feature_id: fId,
                  enabled: true,
                  source: 'plan',
                  reason: 'Seeded active standard plan',
                });
              }
            }
          }
        }

        if (svc[0]) {
          const passwordHash = await hashSecretArgon2id(randomBytes(12).toString('base64url'));
          const totpSecretEnc = encryptAes256Gcm(generateSecret(), appEncryptionKey);
          await db
            .insert(staffUsers)
            .values({
              email: orgSpec.email,
              role: 'org_user',
              service_id: svc[0].id,
              organization_id: orgId,
              password_hash: passwordHash,
              totp_secret_enc: totpSecretEnc,
              must_change_password: false,
            })
            .onConflictDoNothing({ target: staffUsers.email });
        }
      }
    }
  }

  return {
    featuresCount: SEED_FEATURES.length,
    plansCount: SEED_PLANS.length,
    organizationsCount,
    adminEmail,
  };
}
