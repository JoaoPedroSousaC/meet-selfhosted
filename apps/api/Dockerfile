# syntax=docker/dockerfile:1

# Build: instala o monorepo, compila shared e api, gera o Prisma Client.
FROM node:22-alpine AS build
RUN apk add --no-cache libc6-compat && corepack enable
WORKDIR /repo

# Manifestos primeiro: cache do Docker quando só o código muda.
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile

COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @meet/shared build \
 && pnpm --filter @meet/api exec prisma generate \
 && pnpm --filter @meet/api build

# Runtime: reaproveita o /repo já resolvido (node_modules com o Prisma Client
# gerado e o ts-node do seed). Imagem maior, porém sem sofrer com a estrutura
# do virtual store do pnpm — para um app self-hosted, confiabilidade ganha.
FROM node:22-alpine AS runtime
RUN apk add --no-cache libc6-compat && corepack enable
ENV NODE_ENV=production
COPY --from=build /repo /repo
WORKDIR /repo/apps/api

COPY apps/api/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 3100
ENTRYPOINT ["/docker-entrypoint.sh"]
