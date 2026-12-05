import cors from '@fastify/cors';
import type { FastifyInstance } from 'fastify';

export async function registerCorsPlugin(
  app: FastifyInstance,
  allowedOrigins: readonly string[],
): Promise<void> {
  const allowlist = new Set(allowedOrigins);
  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin || allowlist.has(origin)) {
        callback(null, true);
        return;
      }
      const err = new Error('Origin not allowed') as Error & { statusCode?: number };
      err.statusCode = 403;
      callback(err, false);
    },
    credentials: true,
  });
}
