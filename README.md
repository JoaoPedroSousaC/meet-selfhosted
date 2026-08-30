# Meet

Aplicativo de videoconferência self-hosted, para salas de até 20 participantes,
com painel administrativo somente leitura para acompanhar salas ativas e
auditar histórico de participação.

- **Design:** [`docs/superpowers/specs/2026-08-30-meet-selfhosted-design.md`](docs/superpowers/specs/2026-08-30-meet-selfhosted-design.md)
- **Plano da fatia atual:** [`docs/superpowers/plans/`](docs/superpowers/plans/)

## Stack

| Camada | Tecnologia |
|---|---|
| Mídia | LiveKit (SFU self-hosted, Apache 2.0) |
| Backend | NestJS + Prisma + PostgreSQL |
| Frontend | React + Vite + TypeScript + TailwindCSS |
| Monorepo | pnpm workspaces + Turborepo |

## Pré-requisitos

Node >= 20, pnpm >= 9 e Docker rodando.

## Como iniciar

**1. Instalar dependências e criar o `.env`**

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
```

**2. Subir a infraestrutura (PostgreSQL + LiveKit)**

```bash
docker compose -f infra/docker-compose.yml up -d
docker compose -f infra/docker-compose.yml ps    # ambos devem estar Up
```

**3. Subir a aplicação — dois terminais**

```bash
pnpm --filter @meet/api dev     # terminal 1 — API em http://localhost:3100
pnpm --filter @meet/web dev     # terminal 2 — web em http://localhost:5173
```

Abrir <http://localhost:5173>. A tela deve mostrar **Tudo no ar**, com Database
e Livekit em verde. Se algo estiver vermelho, é essa dependência que não subiu.

### O que roda onde, e por quê

Em desenvolvimento o Docker sobe **apenas a infraestrutura**. A API e o web
rodam localmente, para preservar o hot reload do Vite e o watch do NestJS —
dentro de container cada alteração custaria um rebuild.

O `docker compose` de produção, que empacota tudo junto com Caddy e TLS, é
entregável da Fatia 6.

## Portas

| Serviço | Porta | Observação |
|---|---|---|
| Web (Vite) | 5173 | proxy de `/api` para a API |
| API (NestJS) | 3100 | 3000 já é do EvoGest nesta máquina |
| PostgreSQL | 5433 | 5432 já é do EvoGest nesta máquina |
| LiveKit — sinalização | 7880 | HTTP/WebSocket |
| LiveKit — mídia | 7882/udp | tráfego WebRTC, não passa por proxy |

## Comandos

```bash
pnpm test        # suíte completa dos três pacotes
pnpm build       # compila o monorepo
pnpm typecheck   # TypeScript strict em tudo
pnpm format      # Prettier
```

## Parar tudo

```bash
docker compose -f infra/docker-compose.yml down     # mantém os dados
docker compose -f infra/docker-compose.yml down -v  # apaga o volume do Postgres
```

## Estado atual

**Fatia 1 — Esqueleto e infra: concluída.** PostgreSQL e LiveKit em Docker,
API NestJS com ambiente validado na subida e `/health` que verifica de verdade
as duas dependências.

**Fatia 2 — Autenticação: concluída.** Modelos `User` e `Room`, cadastro, login
e logout, senhas com Argon2id, sessão em cookie `httpOnly` e guards de
autenticação e papel. Tela de login no web.

**Próxima — Fatia 3: entrar na sala.** `POST /api/rooms` e
`POST /api/rooms/{slug}/token`, pré-sala com seleção de dispositivos, e duas
pessoas se vendo e ouvindo — a primeira chamada real.

### Criar a primeira conta

```bash
curl -X POST http://localhost:3100/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@empresa.com","name":"Seu Nome","password":"uma-senha-de-12-ou-mais"}'
```

Para promover a conta a `ADMIN` (o painel da Fatia 5 vai exigir):

```bash
docker exec meet-postgres-1 psql -U meet -d meet \
  -c "UPDATE \"User\" SET role='ADMIN' WHERE email='voce@empresa.com';"
```
