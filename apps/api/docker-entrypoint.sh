#!/bin/sh
set -e

cd /repo/apps/api

echo "→ aplicando migrações do banco…"
pnpm exec prisma migrate deploy

echo "→ garantindo a conta de administrador…"
# Idempotente: não recria se já existe. Em produção exige ADMIN_EMAIL/ADMIN_PASSWORD.
pnpm exec prisma db seed

echo "→ subindo a API…"
exec node dist/main.js
