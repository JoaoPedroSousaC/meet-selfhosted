# syntax=docker/dockerfile:1

# Dev: Vite com HMR. O código-fonte vem por bind mount do compose; a imagem
# carrega só as dependências e o @meet/shared compilado.
# O build de produção do web NÃO está aqui: vive em infra/nginx/Dockerfile,
# que gera o estático servido pelo nginx.
FROM node:22-alpine AS dev
RUN corepack enable
WORKDIR /repo

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile

COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @meet/shared build

WORKDIR /repo/apps/web
EXPOSE 5173
# --host: sem isto o Vite escuta só no loopback do container e a porta
# publicada não responde de fora.
CMD ["pnpm", "exec", "vite", "--host", "0.0.0.0"]
