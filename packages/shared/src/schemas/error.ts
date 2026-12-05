import { z } from 'zod';
import { ErrorCodeSchema } from '../enums.js';

export const ApiErrorSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
  }),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;
