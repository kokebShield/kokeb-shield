import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getAudioManifestByLang,
  getLocalizedPictureCardById,
  getLocalizedPictureCards,
  getLocalizedPictureOptions,
} from '@safe-path/content';
import { LanguageSchema, PictureCardCategorySchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

const here = fileURLToPath(new URL('.', import.meta.url));
const AUDIO_ROOT = resolve(here, '../../../public/audio');

const LangQuerySchema = z.object({
  lang: LanguageSchema.default('en'),
});

const CardsQuerySchema = z.object({
  lang: LanguageSchema.default('en'),
  category: PictureCardCategorySchema.optional(),
});

const CardParamsSchema = z.object({
  id: z.string().min(1).max(80),
});

const AudioParamsSchema = z.object({
  lang: LanguageSchema,
  file: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9_-]+\.mp3$/i, 'Invalid audio filename'),
});

export async function registerPictureAudioRoutes(
  app: FastifyInstance,
  audioRootDir: string = AUDIO_ROOT,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    '/picture-options',
    {
      schema: {
        querystring: LangQuerySchema,
      },
    },
    async (request) => {
      const { lang } = request.query;
      const result = getLocalizedPictureOptions(lang);
      return {
        items: result.items,
        language: lang,
        fallbackLanguage: result.fallbackLanguage,
      };
    },
  );

  typedApp.get(
    '/cards',
    {
      schema: {
        querystring: CardsQuerySchema,
      },
    },
    async (request) => {
      const { lang, category } = request.query;
      const result = getLocalizedPictureCards(lang, category);
      return {
        items: result.items,
        language: lang,
        fallbackLanguage: result.fallbackLanguage,
      };
    },
  );

  typedApp.get(
    '/cards/:id',
    {
      schema: {
        params: CardParamsSchema,
        querystring: LangQuerySchema,
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const { lang } = request.query;
      const card = getLocalizedPictureCardById(id, lang);
      if (!card) {
        return reply.status(404).send({
          error: {
            code: 'NOT_FOUND',
            message: 'Card not found',
          },
        });
      }
      return {
        card,
        language: lang,
        fallbackLanguage: card.fallbackLanguage,
      };
    },
  );

  typedApp.get(
    '/audio/manifest',
    {
      schema: {
        querystring: LangQuerySchema,
      },
    },
    async (request) => {
      const { lang } = request.query;
      const result = getAudioManifestByLang(lang);
      return {
        items: result.items,
        language: lang,
        fallbackLanguage: result.fallbackLanguage,
      };
    },
  );

  typedApp.get(
    '/audio/:lang/:file',
    {
      schema: {
        params: AudioParamsSchema,
      },
    },
    async (request, reply) => {
      const { lang, file } = request.params;
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const targetPath = join(audioRootDir, lang, file);
      const resolvedTarget = resolve(targetPath);
      const resolvedRoot = resolve(audioRootDir);

      if (!resolvedTarget.startsWith(resolvedRoot)) {
        return reply.status(400).send({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid audio path',
          },
        });
      }

      // eslint-disable-next-line security/detect-non-literal-fs-filename
      if (!existsSync(resolvedTarget) || !statSync(resolvedTarget).isFile()) {
        return reply.status(404).send({
          error: {
            code: 'NOT_FOUND',
            message: 'Audio file not found',
          },
        });
      }

      reply.header('Content-Type', 'audio/mpeg');
      reply.header('Cache-Control', 'public, max-age=604800');
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      return reply.send(createReadStream(resolvedTarget));
    },
  );
}
