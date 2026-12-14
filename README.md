# FixFlow

FixFlow is a collaborative operations and issue-resolution platform. This repository contains the React client and the Express API in an npm workspace monorepo. Phase 3 delivers authentication, organizations, memberships, invitations, Admin join requests, technician profiles and Platform Super Admin tooling. Issue management and WorkAssignment are not implemented.

See `docs/architecture.md` for the implemented architecture, `docs/decisions.md` for the decision register and `docs/api.md` for endpoint contracts.

## Requirements

- Node.js 22 LTS or newer (enforced by `engines` in every `package.json`).
- npm 10 or newer.
- MongoDB for the API. Production should use MongoDB Atlas (a replica set is required for transactions). Tests use a one-node WiredTiger `MongoMemoryReplSet`.

## Setup

```bash
npm install
```

Create `server/.env` and `client/.env` yourself; no example env files are committed. Never commit these files (`.env` and `.env.*` are ignored).

### Server environment (`server/.env`)

| Variable                                                | Required | Purpose                                                                             |
| ------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| `MONGODB_URI`                                           | Yes      | MongoDB connection string (Atlas replica set in production)                         |
| `CLIENT_ORIGINS`                                        | Yes      | Comma-separated **exact** http(s) client origins, no paths or trailing slashes      |
| `JWT_ACCESS_SECRET`                                     | Yes      | At least 32 characters; HS256 access-token signing                                  |
| `FINGERPRINT_HASH_SECRET`                               | Yes      | At least 32 characters; refresh fingerprint hashing                                 |
| `REFRESH_TOKEN_ENCRYPTION_KEY`                          | Yes      | Base64 encoding of exactly 32 bytes; delivery-envelope encryption                   |
| `REFRESH_TOKEN_ENCRYPTION_KEY_ID`                       | Yes      | Active encryption key id                                                            |
| `REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY`                 | No       | Previous key for rotation; must be set together with its id                         |
| `REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID`              | No       | Previous key id; must be set together with the previous key                         |
| `COOKIE_DOMAIN`                                         | No       | Optional cookie domain for first-party production cookies                           |
| `COOKIE_SAME_SITE`                                      | No       | `lax` or `none`; production default is `lax` with `COOKIE_DOMAIN`, otherwise `none` |
| `TRUST_PROXY`                                           | No       | Express trust-proxy hop count                                                       |
| `LOG_LEVEL`, `PORT`, `RATE_LIMIT_*`, `*_RATE_LIMIT_MAX` | No       | Logging, port and rate-limit tuning                                                 |
| `SUPER_ADMIN_EMAIL`                                     | No       | Email used by the Super Admin bootstrap CLI when `--email=` is omitted              |

`NODE_ENV=production` enables `Secure` refresh cookies. Refresh tokens are never stored in browser storage; the access token is held in memory.

### Client environment (`client/.env`)

| Variable       | Required | Purpose                                           |
| -------------- | -------- | ------------------------------------------------- |
| `VITE_API_URL` | No       | API base URL; defaults to `http://localhost:4000` |

## Scripts

| Command                                                                 | Purpose                                                          |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm run dev:server`                                                    | Start the API with watch mode                                    |
| `npm run dev:client`                                                    | Start the Vite dev server                                        |
| `npm run lint`                                                          | ESLint flat-config check across both workspaces                  |
| `npm run format:check` / `npm run format`                               | Prettier check / write                                           |
| `npm test`                                                              | Run server (Jest) and client (Vitest) tests                      |
| `npm run build`                                                         | Production builds for both workspaces                            |
| `npm run bootstrap:super-admin --workspace server -- --email=<address>` | Grant Platform Super Admin to an existing active user (CLI only) |
| `npm run verify:transactions --workspace server`                        | Verify commit/rollback on `MONGODB_URI`                          |
| `npm run audit:legacy-data --workspace server`                          | Read-only report on legacy technician data                       |

## Health endpoints

- `GET /health` — process liveness.
- `GET /ready` — 200 only when MongoDB is connected and critical indexes are verified; otherwise 503.

Neither endpoint exposes infrastructure details.

## Verification

```bash
npm test
npm run lint
npm run format:check
npm run build
npm run verify:transactions --workspace server
```

## Deployment checklist

No platform deployment configuration files (for example `vercel.json` or `render.yaml`) are committed. Hosting must be configured manually:

1. Deploy the API with `npm run start --workspace server` and supply the server environment above.
2. Build the client with `npm run build --workspace client` and set `VITE_API_URL` to the deployed API URL.
3. Set `CLIENT_ORIGINS` to the exact deployed client origin; CORS uses credentials and mutations are also checked against Origin/Referer.
4. Use an Atlas replica set for `MONGODB_URI` so transactions succeed; `/ready` gates traffic until critical indexes are verified.
5. Configure first-party cookies for production (`COOKIE_DOMAIN`, `COOKIE_SAME_SITE=lax` where possible; `SameSite=None; Secure` otherwise).
6. Bootstrap the first Platform Super Admin with the protected CLI; there is no public registration or bootstrap endpoint.
7. Confirm `/health` and `/ready` on the deployed API before routing traffic.
