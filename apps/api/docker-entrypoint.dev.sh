#!/bin/sh
set -e

cd /repo/apps/api

echo "→ aplicando migrações do banco…"
pnpm exec prisma migrate deploy

echo "→ garantindo a conta de administrador…"
# Idempotente. Sem ADMIN_EMAIL/ADMIN_PASSWORD usa a conta de dev conhecida
# (admin@mail.com / senha#123) — o seed recusa fazer isso em produção.
pnpm exec prisma db seed

echo "→ subindo a API em modo watch…"
exec pnpm exec nest start --watch
