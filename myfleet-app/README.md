# myfleet — monorepo
Web system that handles the kilometre guarantee of a transport company's carriers: outings, daily km, claims and their verification.

## Stack

- **API:** Node 20 + NestJS + Prisma + Postgres + Redis
- **Web:** Next.js 15 (App Router) + Tailwind + TypeScript
- **Monorepo:** npm workspaces + `concurrently` (runs the dev servers in parallel)
- **Hosting:** single VPS, everything in Docker: Caddy (shared reverse proxy, automatic HTTPS) and a compose stack (api, web, Postgres, Redis, MinIO).

## Quick start

Prerequisites: Node 20+ (`nvm use`), Docker, npm 10+.

```bash
# 1. Install dependencies
npm install

# 2. Start Postgres + Redis + Mailhog
docker compose up -d

# 3. Run dev servers (api + web in parallel via concurrently)
npm run dev
```

Open:
- Web: http://localhost:3000
- API: http://localhost:3001
- API health: http://localhost:3001/health
- Mailhog UI: http://localhost:8025

## Workspaces

| Workspace | Purpose |
|---|---|
| `apps/api` | NestJS backend |
| `apps/web` | Next.js frontend |
| `packages/database` | Prisma schema + client |
| `packages/shared` | Zod schemas, domain logic, types |

## Common commands

```bash
npm run dev                    # all workspaces in parallel
npm run dev:api                # api only
npm run dev:web                # web only

npm run build                  # build all
npm run lint                   # lint all
npm run typecheck              # tsc --noEmit on all

npm run db:generate            # prisma generate
npm run db:migrate:dev         # create + apply migration in dev
npm run db:seed                # seed reference data

npm run docker:up              # start postgres+redis+mailhog
npm run docker:down            # stop them
```

The project documentation (in Polish) is in `../thesis/dokumentacja.md`.
