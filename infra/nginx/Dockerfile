# syntax=docker/dockerfile:1

# Build do web estático (precisa do monorepo por causa do @meet/shared).
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile

COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @meet/shared build && pnpm --filter @meet/web build

# nginx serve o estático, faz o proxy reverso e termina o TLS.
FROM nginx:1.27-alpine AS runtime
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html

# Como template, não como .conf pronto: o entrypoint da imagem roda envsubst em
# /etc/nginx/templates/*.template e escreve o resultado em conf.d, substituindo
# ${DOMAIN} pelo valor do ambiente. É assim que o domínio deixa de ser editado à
# mão neste arquivo.
COPY infra/nginx/default.conf.template /etc/nginx/templates/default.conf.template

# Raiz do desafio ACME, caso um dia o certificado passe a vir do Let's Encrypt.
RUN mkdir -p /var/www/certbot
