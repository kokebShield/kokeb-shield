import type { FastifyServerOptions } from 'fastify';
import type { AppEnv } from '../env.js';

type LoggerConfig = Exclude<FastifyServerOptions['logger'], boolean | undefined>;

const SENSITIVE_FIELDS = [
  'authorization',
  'cookie',
  'cookies',
  'ip',
  'remoteAddress',
  'name',
  'phone',
  'location',
  'message',
  'text',
  'ciphertext',
  'iv',
  'code',
  'codeWord',
  'revokeToken',
  'password',
  'secret',
  'totp',
  'token',
] as const;

export const LOGGER_REDACT_PATHS: string[] = [
  'req.headers',
  'req.body',
  'req.remoteAddress',
  'req.remotePort',
  'res.headers',
  ...SENSITIVE_FIELDS.flatMap((field) => [field, `*.${field}`, `*.*.${field}`]),
];

export function buildLoggerOptions(level: AppEnv['LOG_LEVEL']): LoggerConfig {
  return {
    level,
    // Log events, not people: redact bodies, headers, cookies, IPs, names, phones, locations, ciphertext, and codes.
    redact: {
      paths: LOGGER_REDACT_PATHS,
      censor: '[REDACTED]',
    },
    serializers: {
      req(request) {
        return {
          method: request.method,
          url: request.url,
        };
      },
      res(reply) {
        return {
          statusCode: reply.statusCode,
        };
      },
    },
  };
}
