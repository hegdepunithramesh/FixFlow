# FixFlow

FixFlow is a collaborative operations and issue-resolution platform. This repository contains the React client and the Express API in an npm workspace monorepo.

## Requirements

- Node.js 22 LTS or newer (enforced by `engines` in every `package.json`).
- npm 10 or newer.
- MongoDB Atlas for production. Tests use an in-memory MongoDB.

## Setup

```bash
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Fill in the required values in `server/.env`. The example file documents which variables belong to which phase.

## Scripts

| Command                | Purpose                                         |
| ---------------------- | ----------------------------------------------- |
| `npm run dev:server`   | Start the API with watch mode                   |
| `npm run dev:client`   | Start the Vite dev server                       |
| `npm run lint`         | ESLint flat-config check across both workspaces |
| `npm run format:check` | Prettier check                                  |
| `npm run format`       | Prettier write                                  |
| `npm test`             | Run server (Jest) and client (Vitest) tests     |
| `npm run build`        | Production builds for both workspaces           |

## Health endpoints

- `GET /health` — process liveness.
- `GET /ready` — application readiness, including MongoDB connection state. Returns `503` when the database is not connected.

Neither endpoint exposes infrastructure details.

## Phase 1 scope

Foundation only: configuration, validation, logging, error handling, CORS/origin checks, rate limiting, health endpoints, test harness, CI skeleton and client scaffolding. No authentication, organizations, issues, email, OTP or file storage yet.

See `docs/architecture.md` and `docs/decisions.md` for the approved design and recorded defaults.
