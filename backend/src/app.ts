import { randomUUID } from 'node:crypto';
import { ALL_AI_CARD_IDS } from '@safe-path/content';
import Fastify, { LogController } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type pino from 'pino';
import type { DbClient } from './db/client.js';
import type { AppEnv } from './env.js';
import { AnthropicLlmProvider } from './lib/llm/anthropic.js';
import { GeminiLlmProvider } from './lib/llm/gemini.js';
import type { LlmProvider } from './lib/llm/provider.js';
import { loadReviewedContentIds } from './lib/llm/reviewedIds.js';
import { StaffStreamBus } from './lib/streamBus.js';
import { registerAdminRoutes } from './modules/admin/routes.js';
import { registerAiRoutes } from './modules/ai/routes.js';
import { AiClassificationService } from './modules/ai/service.js';
import { registerAlertsRoutes } from './modules/alerts/routes.js';
import { registerAuditRoutes } from './modules/audit/routes.js';
import { registerCapacityRoutes } from './modules/capacity/routes.js';
import { registerGapsRoutes } from './modules/gaps/routes.js';
import { registerHealthRoutes } from './modules/health/routes.js';
import { registerIntakeRoutes } from './modules/intake/routes.js';
import { registerLicensingRoutes } from './modules/licensing/routes.js';
import { registerPaymentsRoutes } from './modules/payments/routes.js';
import { registerPassportsRoutes, type PassportRouteOptions } from './modules/passports/routes.js';
import { registerPictureAudioRoutes } from './modules/pictureAudio/routes.js';
import { registerReceiptsRoutes } from './modules/receipts/routes.js';
import { registerReferralsRoutes } from './modules/referrals/routes.js';
import { registerServicesRoutes } from './modules/services/routes.js';
import { registerSmsRoutes } from './modules/sms/routes.js';
import { registerStaffAuthRoutes, type StaffAuthRouteOptions } from './modules/staffAuth/routes.js';
import { registerStaffStreamRoutes } from './modules/staffAuth/streamRoutes.js';
import { registerUssdRoutes, registerUssdSimulatorRoute } from './modules/ussd/routes.js';
import { registerVoiceRoutes } from './modules/voice/routes.js';
import { registerCookiePlugin } from './plugins/auth.js';
import { registerCorsPlugin } from './plugins/cors.js';
import { registerErrorHandlers } from './plugins/errors.js';
import { registerHelmetPlugin } from './plugins/helmet.js';
import { buildLoggerOptions } from './plugins/logger.js';
import { registerRateLimitPlugin } from './plugins/rateLimit.js';

class SilentRequestLogController extends LogController {
  override isLogDisabled(): boolean {
    return true;
  }
}

export interface BuildAppOptions {
  db?: DbClient;
  streamBus?: StaffStreamBus;
  llmProvider?: LlmProvider;
  passportRoutes?: PassportRouteOptions;
  staffAuthRoutes?: StaffAuthRouteOptions;
  loggerStream?: pino.DestinationStream;
  enableRequestLogging?: boolean;
  reviewedContentIds?: ReadonlySet<string>;
  aiTimeoutMs?: number;
  aiMaxPerIpPerMinute?: number;
  aiMaxPerSessionPerMinute?: number;
}

export async function buildApp(env: AppEnv, options: BuildAppOptions = {}) {
  const loggerBase = buildLoggerOptions(env.LOG_LEVEL);
  const app = Fastify({
    logger: options.loggerStream ? { ...loggerBase, stream: options.loggerStream } : loggerBase,
    ...(options.enableRequestLogging ? {} : { logController: new SilentRequestLogController() }),
    genReqId: () => randomUUID(),
    bodyLimit: 64 * 1024,
  });
  const streamBus = options.streamBus ?? new StaffStreamBus();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandlers(app);
  await registerHelmetPlugin(app);
  await registerCorsPlugin(app, env.CORS_ORIGINS);
  await registerRateLimitPlugin(app);
  await registerCookiePlugin(app);
  await registerUssdSimulatorRoute(app);

  app.get('/', async () => ({
    name: 'Safe Path API',
    status: 'ok',
    message: 'Backend is running. Use /api/v1/health for the health check.',
    health: '/api/v1/health',
  }));

  const defaultProvider =
    env.AI_PROVIDER === 'gemini'
      ? new GeminiLlmProvider({ apiKey: env.GOOGLE_API_KEY, model: env.AI_MODEL })
      : env.AI_PROVIDER === 'anthropic'
        ? new AnthropicLlmProvider({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL })
        : env.GOOGLE_API_KEY.trim()
          ? new GeminiLlmProvider({ apiKey: env.GOOGLE_API_KEY, model: env.AI_MODEL })
          : new AnthropicLlmProvider({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL });

  const aiService = new AiClassificationService({
    aiEnabled: env.AI_ENABLED,
    provider: options.llmProvider ?? defaultProvider,
    reviewedContentIds:
      options.reviewedContentIds ?? new Set([...loadReviewedContentIds(), ...ALL_AI_CARD_IDS]),
    timeoutMs: options.aiTimeoutMs ?? env.AI_TIMEOUT_MS,
    maxTurns: env.AI_MAX_TURNS,
    ...(options.aiMaxPerIpPerMinute !== undefined
      ? { maxPerIpPerMinute: options.aiMaxPerIpPerMinute }
      : {}),
    ...(options.aiMaxPerSessionPerMinute !== undefined
      ? { maxPerSessionPerMinute: options.aiMaxPerSessionPerMinute }
      : {}),
  });

  await app.register(
    async (scopedApp) => {
      await registerHealthRoutes(scopedApp);
      await registerPictureAudioRoutes(scopedApp);
      await registerReceiptsRoutes(scopedApp, env);
      await registerUssdRoutes(scopedApp);
      await registerSmsRoutes(scopedApp);
      registerAiRoutes(scopedApp, aiService);
      await registerVoiceRoutes(scopedApp, env);
    },
    { prefix: '/api/v1' },
  );

  if (options.db) {
    const db = options.db;
    await app.register(
      async (scopedApp) => {
        await registerServicesRoutes(scopedApp, db);
        await registerPassportsRoutes(scopedApp, db, {
          ...options.passportRoutes,
          streamBus,
        });
        await registerAlertsRoutes(scopedApp, db, env, streamBus);
        await registerStaffAuthRoutes(scopedApp, db, env, options.staffAuthRoutes);
        await registerIntakeRoutes(scopedApp, db, env, streamBus);
        await registerReferralsRoutes(scopedApp, db, env, streamBus);
        await registerCapacityRoutes(scopedApp, db, env);
        await registerGapsRoutes(scopedApp, db, env);
        await registerAuditRoutes(scopedApp, db, env);
        await registerAdminRoutes(scopedApp, db, env);
        await registerLicensingRoutes(scopedApp, db, env);
        await registerPaymentsRoutes(scopedApp, db, env);
        await registerStaffStreamRoutes(scopedApp, db, env, streamBus);
      },
      { prefix: '/api/v1' },
    );
  }
  return app;
}
