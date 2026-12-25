FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --prod=false

COPY packages/shared packages/shared
COPY apps/api apps/api

EXPOSE 4000
CMD ["pnpm", "--filter", "@factory-ops/api", "exec", "tsx", "src/index.ts"]
