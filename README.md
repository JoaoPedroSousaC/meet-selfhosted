# Meet

Aplicativo de videoconferência self-hosted para até 20 participantes, com painel administrativo para acompanhamento e auditoria.

## Tecnologias

- **Mídia:** LiveKit (SFU self-hosted)
- **Backend:** NestJS + Prisma + PostgreSQL
- **Frontend:** React + Vite + TypeScript + TailwindCSS
- **Infra:** Docker, pnpm workspaces + Turborepo

## Ambiente de Desenvolvimento

O ambiente roda totalmente via Docker, com hot-reload ativo. Node/pnpm no host são necessários apenas para testes E2E.

**1. Subir a stack:**
```bash
docker compose -f infra/docker-compose.yml up -d --build
# ou usando o atalho: pnpm docker:up
```

**2. Acessar a aplicação:**
Abra [http://localhost:5173](http://localhost:5173). 
*Conta padrão de admin:* `admin@mail.com` / `senha#123`

### Comandos Úteis

```bash
pnpm docker:logs    # Ver logs da API e Web
pnpm docker:down    # Parar serviços (mantém dados)
pnpm test           # Executar testes
pnpm typecheck      # Checar tipagem
```

> **Nota:** Modificações no `packages/shared` exigem rebuild (`pnpm docker:up`). Novas migrações devem rodar no container da API.

## Deploy em Produção

O ambiente de produção utiliza Nginx para gerenciar o domínio e TLS.

### 1. Preparação da Rede
- IP local fixo e DDNS configurado.
- Libere as portas no roteador apontando para o IP do servidor:
  - **80/TCP e 443/TCP** (Nginx)
  - **50000-50019/UDP** (Tráfego WebRTC do LiveKit - **obrigatório para vídeo/áudio**)
  - **7881/TCP** (LiveKit Fallback)

### 2. Certificados TLS
Crie a pasta `infra/certs/` e adicione seus certificados do DDNS/Domínio:
- `fullchain.pem` (Certificado + CA bundle concatenados)
- `privkey.pem` (Sua chave privada)

### 3. Configuração
```bash
cp infra/.env.prod.example infra/.env
```
Edite o arquivo `infra/.env` definindo o `DOMAIN` e preenchendo as senhas e secrets.

### 4. Execução
```bash
cd infra
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```
Acesse `https://seu-dominio`. O login só funciona via HTTPS.

## Monitoramento (Opcional)

É possível subir uma stack extra com Prometheus e Grafana. Defina a `GRAFANA_ADMIN_PASSWORD` no seu `infra/.env` e execute:

```bash
docker compose -f infra/docker-compose.prod.yml \
               -f infra/docker-compose.local.yml \
               -f infra/docker-compose.obs.yml up -d
```

Acesse o Grafana localmente via `http://localhost:3000`.

---
*Para troubleshoot avançado (problemas de TURN corporativo, conexões em loopback de casa, ou renovação de certificado), consulte o histórico deste repositório ou verifique logs via `docker compose logs`.*
