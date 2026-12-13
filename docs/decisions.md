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

## Phase 2 authentication decisions

- Registration creates an active account immediately and does not auto-login. No OTP or email verification.
- Passwords use bcrypt cost 12. JWT access tokens are HS256, 15 minutes, pinned on both sign and verify.
- Refresh tokens are 48 random bytes, stored only as SHA-256 hashes, with 7-day expiry and 30-day post-event retention.
- Rotation: lease claim → preallocated successor id → encrypted envelope → successor record → conditional parent finalization. Envelope precedes successor so crashes are recoverable.
- Delivery envelopes use AES-256-GCM with env-only active/previous key ids. Plaintext tokens and keys are never stored or logged.
- `purgeAt` TTL is housekeeping only; auth and reuse decisions always use application timestamps.
- Legitimate refresh races inside the 30s grace window receive `REFRESH_RACE` or are recovered from the envelope without family revocation. Reuse after the window, a revoked successor/family, or an auth-tag failure revokes the family and increments `tokenVersion`.
- Fingerprint mismatch inside the grace window is logged but not punitive; IP changes from mobile networks, NAT or VPNs are not proof of theft.
- Missing encryption key is a retryable 503, not token theft. Auth-tag failure is a security failure.
- Jest requires a static `os` runtime adapter for MongoDB client metadata; configured in the test DB helper.
- Hardening: envelopes carry `familyId`; revocation deletes envelopes by family and re-queries after the update. Rotation rechecks parent/family state before successor creation and finalization and revokes orphan successors. Reconciliation decrypts envelopes first, skips when keys are unavailable, and treats auth failures as family revocations. Reconciliation reruns on MongoDB reconnection with non-overlapping execution.
- Auth rate limits are separate and env-configurable; successful logins do not consume the failed-login allowance; failed logins are keyed by HMAC of the normalized email. Unknown users perform a dummy bcrypt comparison.
- Cookie `maxAge` is derived from `REFRESH_TOKEN_TTL_MS`; previous encryption key and key id must be configured together.

## Deferred work

OTP generation/verification, email verification during registration, and forgot/reset-password flows are stretch features. No placeholder code, fields or disabled checks for them exist in the initial build.
