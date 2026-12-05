import { API_ROUTES } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { SmsInboundRequestSchema, SmsInboundResponseSchema } from './schema.js';
import { handleSimulatedSmsInbound } from './service.js';

export async function registerSmsRoutes(app: FastifyInstance): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post(
    API_ROUTES.SMS_INBOUND,
    {
      config: {
        rateLimit: {
          max: 30,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: SmsInboundRequestSchema,
        response: {
          200: SmsInboundResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const response = await handleSimulatedSmsInbound(request.body);
      return reply.status(200).send(response);
    },
  );
}
