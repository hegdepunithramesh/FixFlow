# Architecture Decisions

These defaults were approved for the whole project. Full rationale lives in the approved architecture v3.

## Resolved defaults

| #   | Decision                               | Default                                                                                                                                                                                                                                       |
| --- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Technician visibility                  | Assigned + unassigned issues only; technicians may create issues                                                                                                                                                                              |
| 2   | Technician reassignment                | Strictly Owner/Admin                                                                                                                                                                                                                          |
| 3   | Reopen                                 | Owner/Admin and assigned technician, from `resolved` only, reason mandatory, assignee retained                                                                                                                                                |
| 4   | Reporter delete/restore                | Only own issues while `open`; recycle bin shows own deleted issues                                                                                                                                                                            |
| 5   | Upvote                                 | Removable toggle, one per user, informational only                                                                                                                                                                                            |
| 6   | Analytics visibility                   | Owner/Admin only                                                                                                                                                                                                                              |
| 7   | Activity records on permanent deletion | Retain immutable logs; delete operational records only                                                                                                                                                                                        |
| 8   | CSRF                                   | Origin/Referer allow-list check on mutations; double-submit not enabled                                                                                                                                                                       |
| 9   | Tokens                                 | Access 15 min, refresh 7 days; production custom domains under one parent domain with `Secure` and `SameSite=Lax`; fallback `SameSite=None; Secure`; exact-origin CORS + credentials; logout revokes current family, `logout-all` revokes all |
| 10  | Owner transfer                         | Any active member; previous Owner becomes Admin                                                                                                                                                                                               |
| 11  | Organization archive                   | Archive-only; memberships and invitations retained, access blocked                                                                                                                                                                            |
| 12  | Invitations                            | Non-registered emails allowed; 7-day expiry; Owner role never invitable                                                                                                                                                                       |
| 13  | Attachments                            | Direct signed upload; 10 MB per file, 10 files per issue; JPEG, PNG, WebP, PDF                                                                                                                                                                |
| 14  | Resolution note                        | Required on the `resolve` transition only                                                                                                                                                                                                     |
| 15  | Test database                          | `mongodb-memory-server` with optional `MONGODB_TEST_URI` override                                                                                                                                                                             |
| 16  | Email provider                         | Resend behind `config/emailProvider.js`; swappable in one file                                                                                                                                                                                |
| 17  | Outbox processor                       | Render Cron Job calling a secret-guarded endpoint; no Redis and no separate worker service                                                                                                                                                    |
| 18  | Invitation token                       | Encrypted in outbox payload, redacted from logs, cleared after successful delivery                                                                                                                                                            |

## Final refinements

- Node.js 22 LTS for local development, `engines` and GitHub Actions.
- ESLint 9 flat configuration in `eslint.config.js`.
- `GET /health` for liveness; `GET /ready` for MongoDB-aware readiness; no sensitive infrastructure details.
- Environment validation is a pure `parseEnv(raw)` factory; tests use controlled values and never read a real `.env`.
- Origin validation: exact `Origin`; if absent, derive from `Referer`; reject mutations when neither establishes an allowed origin. Tests and local dev configure trusted origins explicitly.
- Tests are written in every phase, not deferred.
- Deadline priority: secure core functionality and tests over optional polish or stretch features.
- CodeZero usage must be genuine and recorded honestly in `docs/code0-usage.md`.
- Phase 1 test-DB note: `mongodb-memory-server` remains the intended integration-test database strategy. In Phase 1 it verifies the test harness; `/ready` success and failure are verified with injected database state plus a live process check. A full mongoose-over-memory-server test was deferred after a Jest-specific client-metadata handshake incompatibility with mongoose 9; revisit with `MONGODB_TEST_URI` in a later phase.

## Deferred work

OTP generation/verification, email verification during registration, and forgot/reset-password flows are stretch features. No placeholder code, fields or disabled checks for them exist in the initial build.
