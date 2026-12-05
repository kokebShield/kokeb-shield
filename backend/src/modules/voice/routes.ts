import {
  API_ROUTES,
  ApiErrorSchema,
  VoiceTtsRequestSchema,
  VoiceTtsResponseSchema,
} from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppEnv } from '../../env.js';

const HASAB_TTS_URL = 'https://api.hasab.ai/api/v1/tts/synthesize';
const LANGUAGE_CODES = { en: 'eng', am: 'amh', om: 'orm', ti: 'tir' } as const;

export async function registerVoiceRoutes(app: FastifyInstance, env: AppEnv): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  typedApp.post(
    API_ROUTES.VOICE_TTS,
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        body: VoiceTtsRequestSchema,
        response: { 200: VoiceTtsResponseSchema, 502: ApiErrorSchema, 503: ApiErrorSchema },
      },
    },
    async (request, reply) => {
      if (!env.HASAB_API_KEY) {
        return reply.status(503).send({
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Voice service is not configured' },
        });
      }
      const upstream = await fetch(HASAB_TTS_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.HASAB_API_KEY}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          text: request.body.text,
          language: LANGUAGE_CODES[request.body.language],
          speaker_name: request.body.speakerName,
          sample_rate: 16000,
        }),
      }).catch(() => null);

      if (!upstream?.ok)
        return reply.status(502).send({
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Voice service unavailable' },
        });
      const audio = Buffer.from(await upstream.arrayBuffer()).toString('base64');
      return reply.status(200).send({ audioBase64: audio, mimeType: 'audio/wav' });
    },
  );
}
