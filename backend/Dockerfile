# syntax=docker/dockerfile:1

FROM node:20-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable

FROM base AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY packages/nlp/package.json packages/nlp/tsconfig.json packages/nlp/tsconfig.build.json ./packages/nlp/
COPY packages/content/package.json packages/content/tsconfig.json packages/content/tsconfig.build.json ./packages/content/
COPY backend/package.json backend/tsconfig.json ./backend/
RUN pnpm install --frozen-lockfile --filter @safe-path/api...
COPY packages/shared/src ./packages/shared/src
COPY packages/nlp/src ./packages/nlp/src
COPY packages/nlp/data ./packages/nlp/data
COPY packages/content/src ./packages/content/src
COPY packages/content/locales ./packages/content/locales
COPY packages/content/picture-options.json packages/content/picture-cards.json packages/content/audio-manifest.json ./packages/content/
COPY packages/content/ussd-menu.json packages/content/women-rights-ethiopia.json ./packages/content/
COPY backend/src ./backend/src
RUN pnpm --filter @safe-path/shared build && pnpm --filter @safe-path/nlp build && pnpm --filter @safe-path/content build && pnpm --filter @safe-path/api build

FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=build /app/packages/shared/package.json ./packages/shared/
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/nlp/package.json ./packages/nlp/
COPY --from=build /app/packages/nlp/dist ./packages/nlp/dist
COPY --from=build /app/packages/content/package.json ./packages/content/
COPY --from=build /app/packages/content/dist ./packages/content/dist
COPY --from=build /app/backend/package.json ./backend/
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/src/db/migrations ./backend/dist/db/migrations
RUN pnpm install --prod --frozen-lockfile --filter @safe-path/api...

USER node
EXPOSE 3001
CMD ["node", "backend/dist/server.js"]
