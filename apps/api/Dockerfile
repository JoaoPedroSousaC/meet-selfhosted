# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat && corepack enable
WORKDIR /repo

# Dependências. Manifestos primeiro: o cache do Docker sobrevive quando só o
# código muda. Estágio compartilhado por dev e produção.
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile

# Fontes, @meet/shared compilado e Prisma Client gerado.
FROM deps AS source
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @meet/shared build \
 && pnpm --filter @meet/api exec prisma generate

# Dev: o compose monta apps/api/src por cima e o Nest recompila sozinho. As
# node_modules ficam na imagem — nenhum mount as cobre, então os binários
# nativos (argon2, engines do Prisma) são os do container, não os do host.
FROM source AS dev
WORKDIR /repo/apps/api
COPY apps/api/docker-entrypoint.dev.sh /docker-entrypoint.dev.sh
RUN chmod +x /docker-entrypoint.dev.sh
EXPOSE 3100
ENTRYPOINT ["/docker-entrypoint.dev.sh"]

# Build de produção.
FROM source AS build
RUN pnpm --filter @meet/api build

# Runtime: reaproveita o /repo já resolvido (node_modules com o Prisma Client
# gerado e o ts-node do seed). Imagem maior, porém sem sofrer com a estrutura
# do virtual store do pnpm — para um app self-hosted, confiabilidade ganha.
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /repo /repo
WORKDIR /repo/apps/api

COPY apps/api/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 3100
ENTRYPOINT ["/docker-entrypoint.sh"]
