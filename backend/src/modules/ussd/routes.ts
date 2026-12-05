import { API_ROUTES } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  UssdRequestSchema,
  UssdResponseSchema,
  UssdSimulatorRequestSchema,
  UssdSimulatorResponseSchema,
} from './schema.js';
import { handleSimulatedUssd, handleUssdSimulator } from './service.js';

export async function registerUssdSimulatorRoute(app: FastifyInstance): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  typedApp.post(
    API_ROUTES.USSD_SIMULATOR,
    {
      config: {
        rateLimit: {
          max: 120,
          timeWindow: '1 minute',
          keyGenerator: () => 'global-ussd-simulator',
        },
      },
      schema: {
        body: UssdSimulatorRequestSchema,
        response: { 200: UssdSimulatorResponseSchema },
      },
    },
    async (request, reply) => reply.status(200).send(handleUssdSimulator(request.body)),
  );
}

export async function registerUssdRoutes(app: FastifyInstance): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post(
    API_ROUTES.USSD,
    {
      config: {
        rateLimit: {
          max: 30,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: UssdRequestSchema,
        response: {
          200: UssdResponseSchema,
        },
      },
    },
    async (request, reply) => {
      return reply.status(200).send(handleSimulatedUssd(request.body));
    },
  );
}
