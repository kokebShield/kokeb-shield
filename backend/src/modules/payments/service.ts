import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PaymentMethod, PaymentSummary, StaffProfile } from '@safe-path/shared';
import { and, desc, eq, gte, lte } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import {
  bankAccounts,
  licences,
  organizations,
  payments,
  plans,
  staffUsers,
} from '../../db/schema.js';
import type { AppEnv } from '../../env.js';
import { writeAuditLog } from '../audit/service.js';
import { activateLicenceForPlan } from '../licensing/service.js';
import { BankTransferAdapter } from './bankTransfer.adapter.js';
import { GatewayAdapter } from './gateway.adapter.js';
import type { InitiatePaymentResult, PaymentProvider } from './provider.js';
import { generatePaymentReceiptPdf } from './receiptPdf.js';
import { TelebirrAdapter } from './telebirr.adapter.js';

export class PaymentNotFoundError extends Error {}
export class PaymentForbiddenError extends Error {}
export class PaymentValidationError extends Error {}

const ALLOWED_RECEIPT_MIMES = new Map<string, string>([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['application/pdf', '.pdf'],
]);
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

export function getPaymentProvider(method: PaymentMethod, env: AppEnv): PaymentProvider {
  if (method === 'telebirr') return new TelebirrAdapter(env);
  if (method === 'gateway') return new GatewayAdapter(env);
  return new BankTransferAdapter();
}

export async function listActiveBankAccounts(db: DbClient) {
  return db
    .select({
      id: bankAccounts.id,
      bankName: bankAccounts.bank_name,
      accountName: bankAccounts.account_name,
      accountNumber: bankAccounts.account_number,
      branch: bankAccounts.branch,
    })
    .from(bankAccounts)
    .where(eq(bankAccounts.active, true));
}

export async function createBankAccountAdmin(
  db: DbClient,
  actorStaffId: string,
  input: { bankName: string; accountName: string; accountNumber: string; branch: string },
) {
  const [inserted] = await db
    .insert(bankAccounts)
    .values({
      bank_name: input.bankName,
      account_name: input.accountName,
      account_number: input.accountNumber,
      branch: input.branch,
      active: true,
    })
    .returning();

  await writeAuditLog(db, {
    actorStaffId,
    action: 'admin.bank_account.created',
    objectType: 'bank_account',
    objectId: inserted!.id,
    details: { bankName: inserted!.bank_name },
  });

  return {
    id: inserted!.id,
    bankName: inserted!.bank_name,
    accountName: inserted!.account_name,
    accountNumber: inserted!.account_number,
    branch: inserted!.branch,
  };
}

export async function initiateOrgPayment(
  db: DbClient,
  env: AppEnv,
  organizationId: string,
  planId: string,
  method: PaymentMethod,
): Promise<{
  paymentId: string;
  initiation: InitiatePaymentResult;
  amountEtb: number;
  bankAccounts?: Awaited<ReturnType<typeof listActiveBankAccounts>>;
}> {
  const [orgRows, planRows, licRows] = await Promise.all([
    db.select().from(organizations).where(eq(organizations.id, organizationId)).limit(1),
    db.select().from(plans).where(eq(plans.id, planId)).limit(1),
    db
      .select()
      .from(licences)
      .where(eq(licences.organization_id, organizationId))
      .orderBy(desc(licences.updated_at))
      .limit(1),
  ]);

  const org = orgRows[0];
  const plan = planRows[0];
  if (!org || !plan || !plan.active) {
    throw new PaymentNotFoundError('Organization or active plan not found');
  }

  let licenceId = licRows[0]?.id;
  if (!licenceId) {
    const [createdLic] = await db
      .insert(licences)
      .values({ organization_id: org.id, plan_id: plan.id, status: 'pending_payment' })
      .returning({ id: licences.id });
    licenceId = createdLic!.id;
  } else if (licRows[0]?.status === 'none') {
    await db
      .update(licences)
      .set({ plan_id: plan.id, status: 'pending_payment', updated_at: new Date() })
      .where(eq(licences.id, licenceId));
  }

  const reference = `SP-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
  const provider = getPaymentProvider(method, env);
  const initiation = await provider.initiatePayment(
    { id: org.id, name: org.name, email: org.email, phone: org.phone },
    { id: plan.id, key: plan.key, name: plan.name, yearlyPriceEtb: plan.yearly_price_etb },
    plan.yearly_price_etb,
    reference,
  );

  const [paymentRow] = await db
    .insert(payments)
    .values({
      organization_id: org.id,
      licence_id: licenceId,
      plan_id: plan.id,
      amount_etb: plan.yearly_price_etb,
      method,
      provider_reference: reference,
      status: method === 'bank_transfer' ? 'pending_verification' : 'pending',
    })
    .returning();

  const banks = method === 'bank_transfer' ? await listActiveBankAccounts(db) : undefined;
  return {
    paymentId: paymentRow!.id,
    initiation,
    amountEtb: plan.yearly_price_etb,
    ...(banks ? { bankAccounts: banks } : {}),
  };
}

export async function confirmPaymentIdempotent(
  db: DbClient,
  reference: string,
  outcome: 'paid' | 'failed',
  actorStaffId: string | null,
  reason: string,
): Promise<{ status: 'paid' | 'failed'; alreadyProcessed: boolean }> {
  const rows = await db
    .select()
    .from(payments)
    .where(eq(payments.provider_reference, reference))
    .limit(1);
  const payment = rows[0];
  if (!payment) {
    throw new PaymentNotFoundError('Payment reference not found');
  }

  // Idempotency guard: never activate twice if already paid.
  if (payment.status === 'paid') {
    return { status: 'paid', alreadyProcessed: true };
  }

  const now = new Date();
  await db
    .update(payments)
    .set({
      status: outcome,
      verified_by: actorStaffId,
      verified_at: now,
    })
    .where(eq(payments.id, payment.id));

  if (outcome === 'paid') {
    const licenceId = await activateLicenceForPlan(db, {
      organizationId: payment.organization_id,
      planId: payment.plan_id,
      actorStaffId,
      reason,
      now,
    });
    await db.update(payments).set({ licence_id: licenceId }).where(eq(payments.id, payment.id));
  }

  await writeAuditLog(db, {
    actorStaffId,
    action: outcome === 'paid' ? 'payment.confirmed' : 'payment.failed',
    objectType: 'payment',
    objectId: payment.id,
    details: { reference, method: payment.method, amountEtb: payment.amount_etb },
    reason,
    at: now,
  });

  return { status: outcome, alreadyProcessed: false };
}

export async function verifyOrgPayment(
  db: DbClient,
  env: AppEnv,
  organizationId: string,
  reference: string,
  mockOutcome: 'paid' | 'failed' = 'paid',
  actorStaffId: string,
) {
  const rows = await db
    .select()
    .from(payments)
    .where(eq(payments.provider_reference, reference))
    .limit(1);
  const payment = rows[0];
  if (!payment) {
    throw new PaymentNotFoundError('Payment reference not found');
  }
  if (payment.organization_id !== organizationId) {
    throw new PaymentForbiddenError('Cannot verify another organization payment');
  }
  if (payment.method === 'bank_transfer') {
    throw new PaymentValidationError('Bank transfers require admin receipt verification.');
  }
  if (payment.status === 'paid') {
    return { status: 'paid' as const, alreadyProcessed: true };
  }

  const provider = getPaymentProvider(payment.method as PaymentMethod, env);
  const result = await provider.verifyPayment(reference, mockOutcome);
  if (result.status === 'paid' || result.status === 'failed') {
    return confirmPaymentIdempotent(
      db,
      reference,
      result.status,
      actorStaffId,
      `Verified via ${payment.method} (${env.PAYMENT_MODE})`,
    );
  }
  return { status: result.status, alreadyProcessed: false };
}

export async function handlePaymentWebhook(
  db: DbClient,
  env: AppEnv,
  method: PaymentMethod,
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
) {
  const provider = getPaymentProvider(method, env);
  const parsed = await provider.handleWebhook(rawBody, headers);
  if (!parsed.verified) {
    throw new PaymentForbiddenError('Invalid webhook signature');
  }
  if (!parsed.providerReference) {
    throw new PaymentValidationError('Missing provider reference in webhook payload');
  }
  return confirmPaymentIdempotent(
    db,
    parsed.providerReference,
    parsed.status,
    null,
    `Webhook callback from ${method}`,
  );
}

export async function submitBankTransferProof(
  db: DbClient,
  env: AppEnv,
  organizationId: string,
  reference: string,
  input: {
    transactionNumber: string;
    transferDate: string;
    mimeType: string;
    fileBase64: string;
  },
) {
  const ext = ALLOWED_RECEIPT_MIMES.get(input.mimeType);
  if (!ext) {
    throw new PaymentValidationError('Only PNG, JPEG, or PDF receipts are allowed.');
  }
  const buffer = Buffer.from(input.fileBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_RECEIPT_BYTES) {
    throw new PaymentValidationError('Receipt file must be between 1 byte and 5 MB.');
  }

  const rows = await db
    .select()
    .from(payments)
    .where(eq(payments.provider_reference, reference))
    .limit(1);
  const payment = rows[0];
  if (!payment) {
    throw new PaymentNotFoundError('Payment reference not found');
  }
  if (payment.organization_id !== organizationId) {
    throw new PaymentForbiddenError('Cannot upload receipt for another organization');
  }

  await mkdir(env.RECEIPT_UPLOAD_DIR, { recursive: true });
  const safeFilename = `receipt-${payment.id}-${randomBytes(4).toString('hex')}${ext}`;
  const fullPath = path.resolve(env.RECEIPT_UPLOAD_DIR, safeFilename);
  await writeFile(fullPath, buffer);

  await db
    .update(payments)
    .set({
      status: 'pending_verification',
      receipt_path: safeFilename,
      receipt_mime: input.mimeType,
      transaction_number: input.transactionNumber.trim(),
      transfer_date: input.transferDate.trim(),
    })
    .where(eq(payments.id, payment.id));

  return { ok: true as const, status: 'pending_verification' as const };
}

export async function listPaymentsAdmin(
  db: DbClient,
  filters: {
    organizationId?: string | undefined;
    method?: string | undefined;
    status?: string | undefined;
    from?: string | undefined;
    to?: string | undefined;
  },
): Promise<PaymentSummary[]> {
  const conditions = [];
  if (filters.organizationId) conditions.push(eq(payments.organization_id, filters.organizationId));
  if (filters.method) conditions.push(eq(payments.method, filters.method));
  if (filters.status) conditions.push(eq(payments.status, filters.status));
  if (filters.from) conditions.push(gte(payments.created_at, new Date(filters.from)));
  if (filters.to) conditions.push(lte(payments.created_at, new Date(filters.to)));

  const [paymentRows, orgRows, planRows, staffRows] = await Promise.all([
    conditions.length > 0
      ? db
          .select()
          .from(payments)
          .where(and(...conditions))
          .orderBy(desc(payments.created_at))
      : db.select().from(payments).orderBy(desc(payments.created_at)),
    db.select({ id: organizations.id, name: organizations.name }).from(organizations),
    db.select({ id: plans.id, name: plans.name }).from(plans),
    db.select({ id: staffUsers.id, email: staffUsers.email }).from(staffUsers),
  ]);

  const orgNameById = new Map(orgRows.map((o) => [o.id, o.name]));
  const planNameById = new Map(planRows.map((p) => [p.id, p.name]));
  const staffEmailById = new Map(staffRows.map((u) => [u.id, u.email]));

  return paymentRows.map((p) => ({
    id: p.id,
    organizationId: p.organization_id,
    organizationName: orgNameById.get(p.organization_id) ?? 'Organization',
    planId: p.plan_id,
    planName: planNameById.get(p.plan_id) ?? 'Plan',
    amountEtb: p.amount_etb,
    method: p.method as PaymentSummary['method'],
    providerReference: p.provider_reference,
    status: p.status as PaymentSummary['status'],
    hasReceipt: Boolean(p.receipt_path),
    transactionNumber: p.transaction_number,
    transferDate: p.transfer_date,
    verifiedByEmail: p.verified_by ? (staffEmailById.get(p.verified_by) ?? null) : null,
    verifiedAt: p.verified_at ? p.verified_at.toISOString() : null,
    rejectionReason: p.rejection_reason,
    createdAt: p.created_at.toISOString(),
  }));
}

export async function verifyBankPaymentAdmin(
  db: DbClient,
  actorStaffId: string,
  paymentId: string,
  decision: 'approve' | 'reject',
  reason: string,
): Promise<void> {
  const rows = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  const payment = rows[0];
  if (!payment) {
    throw new PaymentNotFoundError('Payment not found');
  }
  const now = new Date();

  if (decision === 'approve') {
    await confirmPaymentIdempotent(
      db,
      payment.provider_reference,
      'paid',
      actorStaffId,
      reason || 'Admin approved bank transfer receipt',
    );
    return;
  }

  await db
    .update(payments)
    .set({
      status: 'rejected',
      verified_by: actorStaffId,
      verified_at: now,
      rejection_reason: reason,
    })
    .where(eq(payments.id, payment.id));

  await writeAuditLog(db, {
    actorStaffId,
    action: 'admin.payment.rejected',
    objectType: 'payment',
    objectId: payment.id,
    details: { reference: payment.provider_reference, organizationId: payment.organization_id },
    reason,
    at: now,
  });
}

export async function refundPaymentAdmin(
  db: DbClient,
  actorStaffId: string,
  paymentId: string,
  reason: string,
): Promise<void> {
  const rows = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  const payment = rows[0];
  if (!payment) {
    throw new PaymentNotFoundError('Payment not found');
  }
  const now = new Date();
  await db
    .update(payments)
    .set({
      status: 'refunded',
      rejection_reason: reason,
    })
    .where(eq(payments.id, payment.id));

  if (payment.licence_id) {
    await db
      .update(licences)
      .set({ status: 'suspended', updated_at: now })
      .where(eq(licences.id, payment.licence_id));
  }

  await writeAuditLog(db, {
    actorStaffId,
    action: 'admin.payment.refunded',
    objectType: 'payment',
    objectId: payment.id,
    details: { reference: payment.provider_reference, organizationId: payment.organization_id },
    reason,
    at: now,
  });
}

export async function getAuthorizedReceiptFile(
  db: DbClient,
  env: AppEnv,
  staff: StaffProfile,
  reference: string,
): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
  const rows = await db
    .select()
    .from(payments)
    .where(eq(payments.provider_reference, reference))
    .limit(1);
  const payment = rows[0];
  if (!payment || !payment.receipt_path) {
    throw new PaymentNotFoundError('Receipt file not found');
  }
  if (staff.role !== 'admin' && payment.organization_id !== staff.organizationId) {
    throw new PaymentForbiddenError('Not authorized to view this receipt');
  }
  const safePath = path.resolve(env.RECEIPT_UPLOAD_DIR, path.basename(payment.receipt_path));
  const buffer = await readFile(safePath);
  return {
    buffer,
    mimeType: payment.receipt_mime ?? 'application/octet-stream',
    filename: path.basename(payment.receipt_path),
  };
}

export async function getAuthorizedReceiptPdf(
  db: DbClient,
  staff: StaffProfile,
  reference: string,
): Promise<{ pdf: Buffer; filename: string }> {
  const rows = await db
    .select()
    .from(payments)
    .where(eq(payments.provider_reference, reference))
    .limit(1);
  const payment = rows[0];
  if (!payment || payment.status !== 'paid') {
    throw new PaymentNotFoundError('Paid payment receipt not found');
  }
  if (staff.role !== 'admin' && payment.organization_id !== staff.organizationId) {
    throw new PaymentForbiddenError('Not authorized to download this receipt');
  }
  const [orgRows, planRows] = await Promise.all([
    db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, payment.organization_id))
      .limit(1),
    db.select({ name: plans.name }).from(plans).where(eq(plans.id, payment.plan_id)).limit(1),
  ]);

  const pdf = generatePaymentReceiptPdf({
    organizationName: orgRows[0]?.name ?? 'Partner Organization',
    planName: planRows[0]?.name ?? 'Partner Plan',
    amountEtb: payment.amount_etb,
    method: payment.method,
    reference: payment.provider_reference,
    paidAtIso: (payment.verified_at ?? payment.created_at).toISOString(),
  });
  return { pdf, filename: `safepath-receipt-${payment.provider_reference}.pdf` };
}
