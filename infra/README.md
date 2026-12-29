# Server and deployment

The application runs on one VPS at https://myfleet.sainet.pl.

```
push to main ─> GitHub Actions: tests ─SSH─> deploy.sh on the server: build, start, check
browser ─HTTPS─> Caddy ─┬─ /api, /health, /ready ─> api
                        ├─ /mail (admin only) ────> Mailhog
                        └─ everything else ───────> web
```

The images are built on the server. There is no registry.

| File | Purpose |
|---|---|
| `docker-compose.yml` | the stack: api, web, PostgreSQL, Redis, MinIO, Mailhog |
| `.env.example` | template of `infra/.env` (settings and secrets) |
| `scripts/deploy.sh` | deploys one commit of `main` |
| `caddy/myfleet.caddy` | site block for the Caddyfile on the server |
| `../.github/workflows/ci.yml` | tests, then the deploy |

## First start

Needs Docker with Compose 2.24+, git, curl, about 4 GB of RAM for the build,
a DNS A record `myfleet.sainet.pl` pointing to the server, and a Google OAuth
client: [Clients](https://console.developers.google.com/auth/clients) → Create
client → Web application, with `https://myfleet.sainet.pl` in Authorized
JavaScript origins. Redirect URIs stay empty and the client secret is not used.

1. Clone the repository as the user that will deploy. The user must be in the
   `docker` group.

   ```bash
   sudo install -d -o "$USER" /opt/myfleet
   git clone https://github.com/Sainettt/myfleet.git /opt/myfleet
   cd /opt/myfleet
   cp infra/.env.example infra/.env && chmod 600 infra/.env
   nano infra/.env      # the four empty secrets, GOOGLE_OAUTH_CLIENT_ID, SEED_ADMIN_EMAIL
   ```

2. Network. If Caddy runs in Docker, set `PROXY_NETWORK` in `infra/.env` to the
   network Caddy is attached to (`docker network ls`). If Caddy is installed on
   the host, create an empty one: `docker network create proxy-net`.

3. Start the stack and load the test data. Run the seed only once.

   ```bash
   infra/scripts/deploy.sh
   docker compose -f infra/docker-compose.yml exec api node_modules/.bin/tsx prisma/seed.ts
   ```

4. Caddy 2.8+. Paste `caddy/myfleet.caddy` into the Caddyfile and reload
   Caddy. With Caddy on the host, use the `127.0.0.1` addresses from the
   comments. Caddy gets the certificate itself.

5. Check: `curl https://myfleet.sainet.pl/ready` answers 200 with JSON.

## Signing in

- **Owner:** the Google button. The seed gave the `admin` account the address
  from `SEED_ADMIN_EMAIL`, so no code is needed.
- **Other employees with Google:** first enter their Google address in
  Użytkownicy. Carriers cannot use Google.
- **Test accounts:** login, password and a code. The codes are at
  https://myfleet.sainet.pl/mail/, which opens only for a signed-in admin.

Keep the admin check on `/mail`: the passwords of the test accounts are public
in this repository, so the mailbox is what protects them.

If Google sign-in does not work, read the codes over SSH:
`ssh -L 8125:127.0.0.1:8125 <server>`, then open http://localhost:8125/mail/.

## Automatic deploy

1. Make a key for GitHub Actions on your computer: `ssh-keygen -t ed25519 -N '' -f myfleet-deploy`.

2. On the server, add the public key to `~/.ssh/authorized_keys` of the deploy
   user, in one line. This key can only run the deploy script:

   ```
   command="/opt/myfleet/infra/scripts/deploy.sh",restrict ssh-ed25519 AAAA... myfleet-deploy
   ```

3. The server accepts SSH only from its Tailscale network. In the Tailscale
   admin console add the tag `tag:ci` to the access rules, let it reach port 22
   of the server, and create an OAuth client with the scope Auth Keys > Write
   and that tag.

4. In GitHub, Settings → Secrets and variables → Actions:

   | Kind | Name | Value |
   |---|---|---|
   | secret | `TS_OAUTH_CLIENT_ID` | ID of the OAuth client |
   | secret | `TS_OAUTH_SECRET` | its secret |
   | secret | `DEPLOY_HOST` | Tailscale address (`100.x.y.z`) of the server |
   | secret | `DEPLOY_USER` | the deploy user |
   | secret | `DEPLOY_SSH_KEY` | the private key file, whole |
   | secret | `DEPLOY_KNOWN_HOSTS` | the server's line from `known_hosts`, starting with the same address as `DEPLOY_HOST` |
   | variable | `DEPLOY_PORT` | only if SSH does not use port 22 |
   | variable | `DEPLOY_ENABLED` | `true`; without it the deploy job is skipped |

After that every push to `main` that passes the tests is deployed. Pull
requests are only tested.

## Everyday commands

```bash
cd /opt/myfleet
docker compose -f infra/docker-compose.yml ps
docker compose -f infra/docker-compose.yml logs -f api
infra/scripts/deploy.sh <full commit hash>     # go back to an older commit
docker compose -f infra/docker-compose.yml exec -T postgres \
  pg_dump -U myfleet myfleet | gzip > myfleet.sql.gz
```

A database client such as DBeaver connects through an SSH tunnel to the server:
host `127.0.0.1`, port `5433`, database and user `myfleet`, password
`POSTGRES_PASSWORD` from `infra/.env`.

Migrations only go forward: going back to an older commit does not undo them.
