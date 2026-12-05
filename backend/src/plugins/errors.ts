import type { ApiError, ErrorCode } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';

function formatSafeError(code: ErrorCode, message: string): ApiError {
  return {
    error: {
      code,
      message,
    },
  };
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => {
    void reply.status(404).send(formatSafeError('NOT_FOUND', 'Route not found'));
  });

  app.setErrorHandler((error, _request, reply) => {
    const errObj = error as { statusCode?: unknown; code?: unknown };
    const statusCode = typeof errObj.statusCode === 'number' ? errObj.statusCode : 500;

    if (statusCode === 400) {
      void reply.status(400).send(formatSafeError('VALIDATION_ERROR', 'Invalid request'));
      return;
    }

    if (statusCode === 403) {
      void reply.status(403).send(formatSafeError('FORBIDDEN', 'Request forbidden'));
      return;
    }

    if (statusCode === 413 || errObj.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
      void reply.status(413).send(formatSafeError('PAYLOAD_TOO_LARGE', 'Payload too large'));
      return;
    }

    if (statusCode === 429) {
      void reply.status(429).send(formatSafeError('RATE_LIMITED', 'Too many requests'));
      return;
    }

    if (statusCode >= 400 && statusCode < 500) {
      void reply.status(statusCode).send(formatSafeError('REQUEST_ERROR', 'Request rejected'));
      return;
    }

    app.log.error({ code: 'INTERNAL_ERROR' }, 'Unhandled request error');
    void reply.status(500).send(formatSafeError('INTERNAL_ERROR', 'Internal server error'));
  });
}
