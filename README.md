# Meet

**A lightweight, self-hosted video conferencing app for small teams (up to 20 people per room), with an admin dashboard for monitoring call quality and auditing meetings.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

Meet runs on your own server: your calls, your data, no third-party cloud. It is built on the [LiveKit](https://livekit.io) SFU, with a NestJS API and a React web client, and ships as a set of Docker Compose files for development and production.

## Validated in production

Meet is not a toy project. Before being open-sourced it was **tested for several days in a real company**, carrying the team's day-to-day meetings, and was **validated** for that use.

In that evaluation, **Meet consumed less CPU and memory than Jitsi Meet**. A big part of the reason is architectural:

- **Jitsi Meet** runs several separate services to carry a call: an XMPP server (Prosody), a focus/conference controller (Jicofo) and a Java video bridge (Jitsi Videobridge), plus the web frontend.
- **Meet** runs a single media server, LiveKit, written in Go and compiled to one binary, next to a small Node.js API and PostgreSQL. There is no XMPP layer and no JVM.

Fewer moving parts means less idle overhead, a smaller attack surface and an easier server to operate.

## Features

**For people in a call**

- Rooms with a shareable link; signed-in users and **guests** (no account, just a name)
- Pre-join screen to test camera and microphone before entering
- Camera, microphone and speaker selection, switchable during the call
- Screen sharing, multiple video layouts and pinning a participant
- In-call chat with message previews, people panel and speaking indicators
- Join/leave sounds
- Mobile-friendly call screen (including iPhone safe areas)
- Clear feedback when the browser can't reach the media server (firewall, VPN, restrictive Wi-Fi), with a retry button

**For administrators**

- **Dashboard** with live rooms and meeting history by day
- **Connections** view: live connection health per participant (good, unstable, dropped), latency, packet loss, bandwidth and devices in use
- **Per-participant timeline**: drops, reconnections, device changes, network changes (Wi-Fi ↔ cellular) and charts over time
- **Whole-meeting view**: every participant on the same time axis, with automatic detection of **collective drops**, a sign that the problem is on the server or its network, not on each person's connection
- **Join failures** for the last 24 hours: who couldn't connect, to which room, why and from which network
- **Invisible observer mode** for admins, recorded in the audit log
- Optional **Prometheus + Grafana** stack for server metrics

**Privacy by design**

- Public IPs are stored **masked** (`187.45.1.x`, or the /48 prefix for IPv6), never in full
- Numeric telemetry samples are deleted after a configurable retention period (5 days by default)
- Passwords hashed with Argon2; sessions in HTTP-only cookies

> The user interface is currently in **Brazilian Portuguese**. Translations are a welcome contribution, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Tech stack

| Layer    | Technology                                           |
| -------- | ---------------------------------------------------- |
| Media    | [LiveKit](https://livekit.io) (self-hosted SFU)      |
| Backend  | NestJS, Prisma, PostgreSQL                           |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS             |
| Tooling  | pnpm workspaces, Turborepo, Jest, Vitest, Playwright |
| Infra    | Docker Compose, Nginx (TLS), Prometheus, Grafana     |

```
apps/
  api/        NestJS API: auth, rooms, LiveKit tokens, dashboard, telemetry
  web/        React client: call UI and admin dashboard
packages/
  shared/     Types and helpers shared by API and web
infra/        Docker Compose files, LiveKit, Nginx and observability config
```

## Quick start (development)

The whole development environment runs in Docker with hot reload. Node.js and pnpm on the host are only needed to run tests and the end-to-end suite.

**Requirements:** Docker with Docker Compose. For tests: Node.js 24 (see `.nvmrc`) and pnpm 11.

```bash
git clone https://github.com/JoaoPedroSousaC/meet-selfhosted.git
cd meet-selfhosted
docker compose -f infra/docker-compose.yml up -d --build
# or: pnpm docker:up
```

Open <http://localhost:5173>.

Development admin account: `admin@mail.com` / `senha#123`. This credential is public and only exists in development; the seed refuses to create it in production.

### Useful commands

```bash
pnpm docker:logs    # Follow API and web logs
pnpm docker:down    # Stop the services (keeps the data)
pnpm test           # Run unit tests
pnpm typecheck      # Type-check every package
```

> Changes to `packages/shared` require a rebuild (`pnpm docker:up`). New Prisma migrations must be created inside the API container.

## Production deployment

Production runs behind Nginx, which handles the domain, TLS and the HTTP → HTTPS redirect.

### 1. Network

- A fixed local IP for the server and a domain or DDNS hostname pointing to it.
- Forward these ports from the router (or open them in the firewall) to the server:
  - **80/TCP and 443/TCP**: Nginx
  - **50000–50019/UDP**: LiveKit WebRTC media, **required for audio and video**
  - **7881/TCP**: LiveKit TCP fallback

### 2. TLS certificates

Create `infra/certs/` and add your certificate files (this folder is git-ignored):

- `fullchain.pem`: certificate and CA bundle concatenated
- `privkey.pem`: private key

### 3. Configuration

```bash
cp infra/.env.prod.example infra/.env
```

Edit `infra/.env`: set `DOMAIN` and fill in every password and secret. Generate each secret with `openssl rand -hex 32`. Never commit `infra/.env`.

### 4. Run

```bash
cd infra
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

Open `https://your-domain`. Login only works over HTTPS.

## Connection monitoring

Each participant's browser reports connection stats to the API every 10 seconds. Someone who is still in the room but has not reported for more than 30 seconds shows as **Dropped**, unless the page went to the background first (they switched apps, locked the phone or hid the tab): then they show as **In background**, because the browser freezes hidden tabs and the silence is expected.

When at least 2 people **and** at least half of the room drop within 60 seconds, the meeting view flags a **collective drop** and shows the time to check in Grafana. Network changes are recorded in browsers that expose them (Chrome and Edge). Wi-Fi network names are never shown: no browser exposes them.

The API records the public network each participant sends from and marks it on the timeline when it changes mid-meeting. Behind Nginx, the API only trusts `X-Forwarded-For` from proxies on a private network.

Events (drops, device changes) are kept indefinitely. Numeric samples (the data behind the charts) are deleted after `TELEMETRY_SAMPLE_RETENTION_DAYS` days, 5 by default.

## Monitoring with Prometheus and Grafana (optional)

Set `GRAFANA_ADMIN_PASSWORD` in `infra/.env` and start the extra stack:

```bash
docker compose -f infra/docker-compose.prod.yml \
               -f infra/docker-compose.local.yml \
               -f infra/docker-compose.obs.yml up -d
```

Grafana listens only on the server's loopback, at <http://localhost:3000>. On a remote server, reach it through an SSH tunnel:

```bash
ssh -L 3000:localhost:3000 user@your-server
```

## Troubleshooting

- **Audio/video never connects but the page loads:** UDP 50000–50019 is not reaching the server. Check port forwarding and the firewall; restrictive networks fall back to TCP 7881.
- **Login does nothing:** session cookies are `Secure`, so production login requires HTTPS.
- **Anything else:** `docker compose logs <service>` for `api`, `livekit` or `nginx` is the best starting point.

## Contributing

Contributions are welcome: bug reports, features, translations and docs. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

To report a security issue, do **not** open a public issue: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © João Pedro
