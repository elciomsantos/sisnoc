# Contexto = raiz do monorepo (ver infra/compose/docker-compose.yml).
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/mcp-server/package.json apps/mcp-server/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN pnpm install --frozen-lockfile --filter @noc/web...

FROM base AS build
COPY apps/web ./apps/web
COPY packages/contracts ./packages/contracts
RUN pnpm --filter @noc/contracts build && pnpm --filter @noc/web build

FROM node:22-alpine AS runtime
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3001
CMD ["pnpm", "--filter", "@noc/web", "start"]
