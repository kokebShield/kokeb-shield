// OWNER: Sosena | TASK: D7
import { ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  AiChatRequestSchema,
  AiChatResponseSchema,
  AiClassifyRequestSchema,
  AiClassifyResponseSchema,
  AiReportRequestSchema,
  AiReportResponseSchema,
} from './schema.js';
import { AiClassificationService, AiRateLimitError } from './service.js';

export function registerAiRoutes(app: FastifyInstance, service: AiClassificationService): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    '/ai/classify',
    {
      schema: {
        body: AiClassifyRequestSchema,
        response: {
          200: AiClassifyResponseSchema,
          429: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await service.classify(request.body, request.ip);
        return reply.status(200).send(result);
      } catch (err) {
        if (err instanceof AiRateLimitError) {
          return reply.status(429).send({
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many requests',
            },
          });
        }
        throw err;
      }
    },
  );

  typed.post(
    '/ai/chat',
    {
      schema: {
        body: AiChatRequestSchema,
        response: {
          200: AiChatResponseSchema,
          429: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await service.chat(request.body, request.ip);
        return reply.status(200).send(result);
      } catch (err) {
        if (err instanceof AiRateLimitError) {
          return reply.status(429).send({
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many requests',
            },
          });
        }
        throw err;
      }
    },
  );

  typed.post(
    '/ai/report',
    {
      schema: {
        body: AiReportRequestSchema,
        response: {
          200: AiReportResponseSchema,
          429: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await service.generateReport(request.body, request.ip);
        return reply.status(200).send(result);
      } catch (err) {
        if (err instanceof AiRateLimitError) {
          return reply.status(429).send({
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many requests',
            },
          });
        }
        throw err;
      }
    },
  );
}
