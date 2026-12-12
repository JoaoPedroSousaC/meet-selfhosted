# Contributing to Meet

Thanks for your interest in improving Meet! Bug reports, features, translations and documentation fixes are all welcome.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- **Bugs:** search the [issues](https://github.com/JoaoPedroSousaC/meet-selfhosted/issues) first. If it is new, open one using the bug report template, with steps to reproduce, browser and OS.
- **Features:** open an issue to discuss the idea before writing a large change, so we can agree on the approach.
- **Security issues:** never in a public issue. See [SECURITY.md](SECURITY.md).

Small fixes (typos, docs, obvious bugs) can go straight to a pull request.

## Development setup

Requirements: Docker with Docker Compose, Node.js 24 (see `.nvmrc`) and pnpm 11.

```bash
git clone https://github.com/JoaoPedroSousaC/meet-selfhosted.git
cd meet-selfhosted
pnpm install
pnpm docker:up        # Postgres, LiveKit, API and web with hot reload
```

Open <http://localhost:5173> and sign in with the development admin `admin@mail.com` / `senha#123`.

Project layout:

| Path              | What lives there                                              |
| ----------------- | ------------------------------------------------------------- |
| `apps/api`        | NestJS API: auth, rooms, LiveKit tokens, dashboard, telemetry |
| `apps/web`        | React client: call UI and admin dashboard                     |
| `packages/shared` | Types and helpers used by both API and web                    |
| `infra`           | Docker Compose, LiveKit, Nginx and observability config       |

## Tests

```bash
pnpm typecheck                      # every package
pnpm test                           # unit tests (API tests need Postgres from pnpm docker:up)
pnpm --filter @meet/web test:e2e    # Playwright end-to-end tests
```

Please add or update tests for the behavior you change. API tests use Jest; web and shared tests use Vitest and Testing Library.

## Database changes

Schema changes go through Prisma migrations, created inside the API container so they run against the development database:

```bash
docker compose -f infra/docker-compose.yml exec api pnpm prisma:migrate --name describe_your_change
```

Commit the generated folder under `apps/api/prisma/migrations/`.

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep each pull request focused on one change.
3. Make sure `pnpm typecheck` and `pnpm test` pass.
4. Format with `pnpm format` (Prettier).
5. Describe **what** changed and **why**, and add screenshots for UI changes.

### Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/) with the app as scope, for example:

```
feat(web): show network type in the people panel
fix(api): reject telemetry from participants who left the room
docs: explain TURN setup behind a corporate firewall
```

## Translations

The interface is currently in Brazilian Portuguese. Helping make it translatable (extracting strings) and adding English or other languages is one of the most useful contributions right now. Open an issue first so the work can be coordinated.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
