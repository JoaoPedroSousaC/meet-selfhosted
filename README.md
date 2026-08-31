# Meet

Aplicativo de videoconferência self-hosted, para salas de até 20 participantes,
com painel administrativo somente leitura para acompanhar salas ativas e
auditar histórico de participação.

## Stack

| Camada | Tecnologia |
|---|---|
| Mídia | LiveKit (SFU self-hosted, Apache 2.0) |
| Backend | NestJS + Prisma + PostgreSQL |
| Frontend | React + Vite + TypeScript + TailwindCSS |
| Monorepo | pnpm workspaces + Turborepo |

## Pré-requisitos

Apenas **Docker** rodando. Node e pnpm no host só são necessários para os testes
E2E (Playwright) — tudo o mais roda em container.

## Como iniciar

```bash
docker compose -f infra/docker-compose.yml up -d --build
docker compose -f infra/docker-compose.yml ps    # os 4 serviços devem estar Up
```

O primeiro build demora alguns minutos (instala o monorepo em duas imagens); os
seguintes reaproveitam o cache enquanto os manifestos não mudarem.

Abrir <http://localhost:5173>. A tela deve mostrar **Tudo no ar**, com Database
e Livekit em verde. Se algo estiver vermelho, é essa dependência que não subiu —
`docker compose -f infra/docker-compose.yml logs api` mostra o porquê.

Não há `.env` para copiar nem seed para rodar à mão: os segredos de dev estão no
compose e a API aplica as migrações e cria a conta admin ao subir.

### O que roda onde, e por quê

Os quatro serviços sobem juntos, **com hot reload preservado**: `apps/api/src` e
`apps/web/src` entram nos containers por bind mount, então o watch do NestJS e o
HMR do Vite reagem à edição no host como se rodassem nele.

O mount é de subdiretórios, nunca da raiz do repo — as `node_modules` ficam
dentro da imagem e não são cobertas por nada. É o que evita o conflito entre os
binários nativos do host (glibc) e os do container (musl: `@node-rs/argon2`,
engines do Prisma, esbuild), sem precisar de volumes de máscara.

Duas consequências que valem lembrar:

- **Alterar `packages/shared` exige rebuild** — ele é compilado dentro da imagem
  e o watch não o cobre: `docker compose -f infra/docker-compose.yml up -d --build api web`.
- **Migrações novas rodam no container**:
  `docker compose -f infra/docker-compose.yml exec api pnpm exec prisma migrate dev --name minha_migracao`.

Para produção existe uma stack separada — nginx servindo o web como estático,
sem Vite. Veja [Deploy em produção](#deploy-em-produção-docker--nginx).

## Portas

| Serviço | Porta | Observação |
|---|---|---|
| Web (Vite) | 5173 | proxy de `/api` para a API |
| API (NestJS) | 3100 | 3000 já é do EvoGest nesta máquina |
| PostgreSQL | 5433 | 5432 já é do EvoGest nesta máquina |
| LiveKit — sinalização | 7880 | HTTP/WebSocket |
| LiveKit — mídia | 7882/udp | tráfego WebRTC, não passa por proxy |

## Comandos

Atalhos do compose (equivalem ao `docker compose -f infra/docker-compose.yml …`):

```bash
pnpm docker:up      # sobe os 4 serviços, reconstruindo o que mudou
pnpm docker:logs    # segue os logs da api e do web
pnpm docker:down    # para tudo
```

Testes e typecheck rodam **dentro dos containers**, onde as dependências estão:

```bash
D="docker compose -f infra/docker-compose.yml exec"
$D api pnpm exec jest                       # 90 testes da API
$D web pnpm exec vitest run                 # 134 testes do web e do shared
$D api pnpm exec tsc -p tsconfig.json --noEmit   # TypeScript strict — o Vitest não checa tipos
$D web pnpm exec tsc --noEmit
```

Com `pnpm install` no host, `pnpm test`, `pnpm typecheck`, `pnpm build` e
`pnpm format` continuam funcionando como antes.

## Parar tudo

```bash
docker compose -f infra/docker-compose.yml down     # mantém os dados
docker compose -f infra/docker-compose.yml down -v  # apaga o volume do Postgres
```

## Estado atual

**Fatia 1 — Esqueleto e infra: concluída.** PostgreSQL e LiveKit em Docker,
API NestJS com ambiente validado na subida e `/health` que verifica de verdade
as duas dependências.

**Fatia 5 — Painel de controle: concluída.** Webhooks do LiveKit com assinatura
validada, log append-only auditável, projeções em sessões e participações, e
painel somente leitura em `/dashboard` para contas `ADMIN`.

**Entrada de convidado.** Quem tem o link entra sem conta, informando apenas o
nome. O painel marca esses participantes como convidados: o nome é
auto-declarado, não autenticado.

**Fatia 4 — Sala completa: concluída.** Controles de microfone, câmera, tela e
sair; tela compartilhada com palco dedicado; chat; mão levantada e reações.

**Fatia 3 — Entrar na sala: concluída.** Criação de sala, emissão do token de
acesso ao SFU, pré-sala com escolha de câmera e microfone, e a chamada de vídeo
funcionando. Provado por E2E com dois navegadores.

**Fatia 2 — Autenticação: concluída.** Modelos `User` e `Room`, cadastro, login
e logout, senhas com Argon2id, sessão em cookie `httpOnly` e guards de
autenticação e papel. Tela de login no web.

**Próxima — Fatia 6: endurecimento.** Compose de produção e documentação de
deploy estão feitos (nginx + TLS via certbot); faltam TURN e o teste de carga a
20 participantes.

### Conta padrão

A API roda o seed a cada subida e cria uma conta `ADMIN` de desenvolvimento:
**admin@mail.com / senha#123**.

É idempotente e **recusa rodar com `NODE_ENV=production`** — a senha é pública e
conhecida, e tem 9 caracteres, abaixo do mínimo de 12 exigido no cadastro. Em
produção a conta nasce de `ADMIN_EMAIL`/`ADMIN_PASSWORD`.

### Testar a chamada de vídeo

Os E2E rodam **no host** (o Playwright precisa dos navegadores instalados), mas
reaproveitam os containers já no ar — o `reuseExistingServer` do
`apps/web/playwright.config.ts` encontra o web em 5173 e a API em 3100 e não sobe
servidor nenhum:

```bash
pnpm install                        # só uma vez, para o Playwright
pnpm --filter @meet/web test:e2e    # 7 testes, incluindo convidado e painel
```

Manualmente, precisa de **duas contas diferentes**: a `identity` do token é o id
do usuário e o LiveKit exige identidade única por sala, então a mesma conta em
duas janelas faz a segunda expulsar a primeira.

### Criar outra conta

```bash
curl -X POST http://localhost:3100/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@empresa.com","name":"Seu Nome","password":"uma-senha-de-12-ou-mais"}'
```

Para promover a conta a `ADMIN` (o painel da Fatia 5 vai exigir):

```bash
docker compose -f infra/docker-compose.yml exec postgres psql -U meet -d meet \
  -c "UPDATE \"User\" SET role='ADMIN' WHERE email='voce@empresa.com';"
```

## Deploy em produção (Docker + nginx)

Tudo roda em containers: nginx (serve o web e faz proxy), a API, o PostgreSQL e
o LiveKit. Você sobe com um comando.

### 1. Pré-requisitos na VPS

- Docker e Docker Compose instalados.
- **IP público** e um **domínio** apontando para ele (registro A) — ex.:
  `meet.seu-dominio.com`.
- **Firewall** liberando:
  - `80` e `443` TCP (nginx / HTTPS)
  - `50000-50019` UDP (mídia WebRTC — vai direto do navegador para a VPS)
  - `7881` TCP (fallback ICE/TCP)

### 2. Configurar os segredos

```bash
cp infra/.env.prod.example infra/.env
# edite infra/.env — nunca comite este arquivo
```

Gere os segredos fortes com `openssl rand -hex 32`. Preencha:
`POSTGRES_PASSWORD`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `JWT_SECRET`, o
primeiro admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD`) e o `LIVEKIT_PUBLIC_URL`
(com TLS: `wss://meet.seu-dominio.com`).

### 3. Subir

```bash
cd infra
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

No primeiro boot a API aplica as migrações e cria o admin a partir do `.env`
(idempotente). Verifique:

```bash
curl http://SEU-IP/api/health     # {"status":"ok","database":"up","livekit":"up"}
```

Abra `http://SEU-IP` e entre com o admin do `.env`. **Troque a senha depois.**

### 4. Ativar o HTTPS (necessário num domínio real)

Sem TLS a câmera não liga fora de `localhost` — o navegador exige HTTPS. Com o
DNS já apontando para a VPS:

```bash
# na VPS, com a stack no ar em HTTP:
docker run --rm -v "$PWD/certbot/conf:/etc/letsencrypt" \
  -v "$PWD/certbot/www:/var/www/certbot" -p 80:80 certbot/certbot \
  certonly --standalone -d meet.SEU-DOMINIO.com
```

Depois, em [infra/nginx/nginx.conf](infra/nginx/nginx.conf), comente o `server`
de HTTP e descomente os dois blocos de HTTPS (trocando `meet.SEU-DOMINIO.com`);
em [infra/docker-compose.prod.yml](infra/docker-compose.prod.yml) descomente a
porta `443` e os volumes do certbot do nginx; ajuste `LIVEKIT_PUBLIC_URL` para
`wss://meet.SEU-DOMINIO.com` no `.env`. Recrie: `docker compose ... up -d --build`.
Renove os certificados com `certbot renew` num cron.

### Comandos úteis

```bash
docker compose -f docker-compose.prod.yml --env-file .env logs -f api
docker compose -f docker-compose.prod.yml --env-file .env down        # para tudo (mantém os dados)
docker compose -f docker-compose.prod.yml --env-file .env down -v     # apaga o volume do Postgres
docker compose -f docker-compose.prod.yml --env-file .env exec postgres \
  pg_dump -U meet meet > backup.sql                                   # backup do banco
```

### Redes muito restritivas (TURN)

Com IP público, a maioria conecta direto. Em redes corporativas que bloqueiam
UDP, é preciso um TURN sobre TLS na 443 — o LiveKit tem um embutido
(`turn` no config) ou use coturn. Só configure se ver usuários travando na
conexão; não é obrigatório para o funcionamento padrão.
