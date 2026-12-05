import {
  API_ROUTES,
  ApiErrorSchema,
  PaymentMethodSchema,
  PaymentSummarySchema,
} from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import { createStaffGuard } from '../../plugins/auth.js';
import {
  PaymentForbiddenError,
  PaymentNotFoundError,
  PaymentValidationError,
  createBankAccountAdmin,
  getAuthorizedReceiptFile,
  getAuthorizedReceiptPdf,
  handlePaymentWebhook,
  initiateOrgPayment,
  listActiveBankAccounts,
  listPaymentsAdmin,
  refundPaymentAdmin,
  submitBankTransferProof,
  verifyBankPaymentAdmin,
  verifyOrgPayment,
} from './service.js';

export async function registerPaymentsRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const orgRead = createStaffGuard(db, env, { requireMfa: true });
  const orgWrite = createStaffGuard(db, env, { requireMfa: true, requireCsrf: true });
  const adminRead = createStaffGuard(db, env, { permission: 'staff:manage' });
  const adminWrite = createStaffGuard(db, env, { permission: 'staff:manage', requireCsrf: true });

  // Org: active bank accounts
  typedApp.get(API_ROUTES.ORG_BANK_ACCOUNTS, { preHandler: orgRead }, async (_req, reply) => {
    const accounts = await listActiveBankAccounts(db);
    return reply.status(200).send({ accounts });
  });

  // Admin: configure bank account
  typedApp.post(
    API_ROUTES.ADMIN_BANK_ACCOUNTS,
    {
      preHandler: adminWrite,
      schema: {
        body: z.object({
          bankName: z.string().trim().min(2).max(120),
          accountName: z.string().trim().min(2).max(160),
          accountNumber: z.string().trim().min(4).max(64),
          branch: z.string().trim().min(2).max(120),
        }),
      },
    },
    async (req, reply) => {
      const account = await createBankAccountAdmin(db, req.staff!.id, req.body);
      return reply.status(201).send({ account });
    },
  );

  // Org: initiate payment
  typedApp.post(
    API_ROUTES.ORG_PAYMENT_INITIATE,
    {
      preHandler: orgWrite,
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        body: z.object({
          planId: z.string().uuid(),
          method: PaymentMethodSchema,
        }),
      },
    },
    async (req, reply) => {
      const orgId = req.staff?.organizationId;
      if (!orgId) {
        return reply.status(403).send({
          error: { code: 'FORBIDDEN', message: 'Account is not linked to an organization' },
        });
      }
      try {
        const result = await initiateOrgPayment(db, env, orgId, req.body.planId, req.body.method);
        return reply.status(201).send(result);
      } catch (err) {
        if (err instanceof PaymentNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Org: verify mock/gateway payment
  typedApp.post(
    API_ROUTES.ORG_PAYMENT_VERIFY,
    {
      preHandler: orgWrite,
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        params: z.object({ reference: z.string().min(4) }),
        body: z.object({ mockOutcome: z.enum(['paid', 'failed']).default('paid') }).optional(),
      },
    },
    async (req, reply) => {
      const orgId = req.staff?.organizationId;
      if (!orgId) {
        return reply.status(403).send({
          error: { code: 'FORBIDDEN', message: 'Account is not linked to an organization' },
        });
      }
      try {
        const res = await verifyOrgPayment(
          db,
          env,
          orgId,
          req.params.reference,
          req.body?.mockOutcome ?? 'paid',
          req.staff!.id,
        );
        return reply.status(200).send(res);
      } catch (err) {
        if (err instanceof PaymentNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        if (err instanceof PaymentForbiddenError) {
          return reply.status(403).send({ error: { code: 'FORBIDDEN', message: err.message } });
        }
        if (err instanceof PaymentValidationError) {
          return reply
            .status(400)
            .send({ error: { code: 'VALIDATION_ERROR', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Org: upload bank transfer proof
  typedApp.post(
    API_ROUTES.ORG_PAYMENT_BANK_PROOF,
    {
      preHandler: orgWrite,
      bodyLimit: 8 * 1024 * 1024,
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      schema: {
        params: z.object({ reference: z.string().min(4) }),
        body: z.object({
          transactionNumber: z.string().trim().min(2).max(120),
          transferDate: z.string().trim().min(4).max(32),
          mimeType: z.string().min(3).max(64),
          fileBase64: z.string().min(4),
        }),
      },
    },
    async (req, reply) => {
      const orgId = req.staff?.organizationId;
      if (!orgId) {
        return reply.status(403).send({
          error: { code: 'FORBIDDEN', message: 'Account is not linked to an organization' },
        });
      }
      try {
        const res = await submitBankTransferProof(db, env, orgId, req.params.reference, req.body);
        return reply.status(200).send(res);
      } catch (err) {
        if (err instanceof PaymentNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        if (err instanceof PaymentForbiddenError) {
          return reply.status(403).send({ error: { code: 'FORBIDDEN', message: err.message } });
        }
        if (err instanceof PaymentValidationError) {
          return reply
            .status(400)
            .send({ error: { code: 'VALIDATION_ERROR', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Provider webhook (signature verified + idempotent)
  typedApp.post(
    API_ROUTES.PAYMENT_WEBHOOK,
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: {
        params: z.object({ method: PaymentMethodSchema }),
      },
    },
    async (req, reply) => {
      try {
        const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
        const result = await handlePaymentWebhook(db, env, req.params.method, rawBody, req.headers);
        return reply.status(200).send({ ok: true, ...result });
      } catch (err) {
        if (err instanceof PaymentForbiddenError) {
          return reply.status(403).send({ error: { code: 'FORBIDDEN', message: err.message } });
        }
        if (err instanceof PaymentNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        if (err instanceof PaymentValidationError) {
          return reply
            .status(400)
            .send({ error: { code: 'VALIDATION_ERROR', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Admin: list all payments with filters
  typedApp.get(
    API_ROUTES.ADMIN_PAYMENTS,
    {
      preHandler: adminRead,
      schema: {
        querystring: z.object({
          organizationId: z.string().uuid().optional(),
          method: z.string().optional(),
          status: z.string().optional(),
          from: z.string().optional(),
          to: z.string().optional(),
        }),
        response: { 200: z.object({ payments: z.array(PaymentSummarySchema) }) },
      },
    },
    async (req, reply) => {
      const items = await listPaymentsAdmin(db, req.query);
      return reply.status(200).send({ payments: items });
    },
  );

  // Admin: approve or reject bank transfer
  typedApp.post(
    API_ROUTES.ADMIN_PAYMENT_VERIFY,
    {
      preHandler: adminWrite,
      schema: {
        params: z.object({ id: z.string().uuid() }),
        body: z.object({
          decision: z.enum(['approve', 'reject']),
          reason: z.string().trim().min(3).max(400),
        }),
        response: { 200: z.object({ ok: z.literal(true) }), 404: ApiErrorSchema },
      },
    },
    async (req, reply) => {
      try {
        await verifyBankPaymentAdmin(
          db,
          req.staff!.id,
          req.params.id,
          req.body.decision,
          req.body.reason,
        );
        return reply.status(200).send({ ok: true });
      } catch (err) {
        if (err instanceof PaymentNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Admin: refund payment
  typedApp.post(
    API_ROUTES.ADMIN_PAYMENT_REFUND,
    {
      preHandler: adminWrite,
      schema: {
        params: z.object({ id: z.string().uuid() }),
        body: z.object({ reason: z.string().trim().min(3).max(400) }),
        response: { 200: z.object({ ok: z.literal(true) }), 404: ApiErrorSchema },
      },
    },
    async (req, reply) => {
      try {
        await refundPaymentAdmin(db, req.staff!.id, req.params.id, req.body.reason);
        return reply.status(200).send({ ok: true });
      } catch (err) {
        if (err instanceof PaymentNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Authorized download of uploaded bank receipt file (outside public/)
  typedApp.get(
    API_ROUTES.ORG_PAYMENT_RECEIPT_FILE,
    {
      preHandler: orgRead,
      schema: { params: z.object({ reference: z.string().min(4) }) },
    },
    async (req, reply) => {
      try {
        const file = await getAuthorizedReceiptFile(db, env, req.staff!, req.params.reference);
        return reply
          .header('content-type', file.mimeType)
          .header('content-disposition', `inline; filename="${file.filename}"`)
          .send(file.buffer);
      } catch (err) {
        if (err instanceof PaymentNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        if (err instanceof PaymentForbiddenError) {
          return reply.status(403).send({ error: { code: 'FORBIDDEN', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Authorized download of PDF payment receipt
  typedApp.get(
    API_ROUTES.ORG_PAYMENT_RECEIPT_PDF,
    {
      preHandler: orgRead,
      schema: { params: z.object({ reference: z.string().min(4) }) },
    },
    async (req, reply) => {
      try {
        const { pdf, filename } = await getAuthorizedReceiptPdf(
          db,
          req.staff!,
          req.params.reference,
        );
        return reply
          .header('content-type', 'application/pdf')
          .header('content-disposition', `attachment; filename="${filename}"`)
          .send(pdf);
      } catch (err) {
        if (err instanceof PaymentNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        if (err instanceof PaymentForbiddenError) {
          return reply.status(403).send({ error: { code: 'FORBIDDEN', message: err.message } });
        }
        throw err;
      }
    },
  );
}
