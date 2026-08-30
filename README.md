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
pnpm test        # suíte completa dos três pacotes (não checa tipos)
pnpm typecheck   # TypeScript strict — rode sempre; o Vitest não checa tipos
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

**Fatia 5 — Painel de controle: concluída.** Webhooks do LiveKit com assinatura
validada, log append-only auditável, projeções em sessões e participações, e
painel somente leitura em `/painel` para contas `ADMIN`.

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

**Próxima — Fatia 6: endurecimento.** TURN, TLS com Caddy, compose de produção,
teste de carga a 20 participantes e documentação de deploy.

### Conta padrão

O seed cria uma conta `ADMIN` para desenvolvimento:

```bash
pnpm --filter @meet/api db:seed     # admin@mail.com / senha#123
```

É idempotente e **recusa rodar com `NODE_ENV=production`** — a senha é pública e
conhecida, e tem 9 caracteres, abaixo do mínimo de 12 exigido no cadastro.

### Testar a chamada de vídeo

```bash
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
docker exec meet-postgres-1 psql -U meet -d meet \
  -c "UPDATE \"User\" SET role='ADMIN' WHERE email='voce@empresa.com';"
```
