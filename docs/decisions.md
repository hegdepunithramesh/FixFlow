# Architecture Decision Register

This is the permanent decision register for FixFlow through Phase 6. Source and tests are authoritative for implemented behavior. Each decision has a stable ID: `D-xx` for implemented decisions and `P-xx` for approved planned decisions. `D-54` (mandatory Reporter organization selection), `D-60`–`D-63` (issue comments), `D-64`–`D-66` (activity timeline) and `D-67`–`D-71` (issue soft deletion and Recycle Bin) are implemented. Full rationale is in `docs/architecture.md`; endpoint contracts are in `docs/api.md`.

## Implemented defaults and decisions

| ID     | Decision             | Implemented default                                                                                                                                                                                                                                                              |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `D-01` | CSRF                 | Origin/Referer allow-list check on mutations; double-submit not enabled                                                                                                                                                                                                          |
| `D-02` | Tokens               | Access 15 min; refresh 7 days with 30-day post-event retention; production custom domains under one parent domain with `Secure` + `SameSite=Lax`, fallback `SameSite=None; Secure`; exact-origin CORS + credentials; logout revokes the current family, `logout-all` revokes all |
| `D-03` | Owner transfer       | Owner-only, initiated by the current Owner and serialized with a short-lived lock; target must be an active member with an active account; previous Owner becomes Admin                                                                                                          |
| `D-04` | Organization archive | Archive-only (`ACTIVE` → `ARCHIVED`); memberships and invitations retained, access blocked                                                                                                                                                                                       |
| `D-05` | Invitations          | Non-registered emails allowed; only `ADMIN`/`REPORTER` are invitational; `OWNER` and `TECHNICIAN` cannot be invited; 7-day expiry                                                                                                                                                |
| `D-06` | Test database        | One-node `MongoMemoryReplSet` (WiredTiger, MongoDB 8.0.4) via `mongodb-memory-server` v12; transaction-capable; static `os` runtime adapter for Jest; no `MONGODB_TEST_URI` override exists in source                                                                            |
| `D-07` | Platform Super Admin | Separate `PlatformAdmin` collection; CLI-only bootstrap; no public registration/bootstrap/grant endpoint; platform actions in `PlatformAuditLog`                                                                                                                                 |

## Phase 1 foundation (implemented)

- `D-08` — Node.js 22 LTS for local development, `engines` and GitHub Actions.
- `D-09` — ESLint 9 flat configuration in `eslint.config.js`.
- `D-10` — `GET /health` for liveness; `GET /ready` for MongoDB-aware readiness; no sensitive infrastructure details.
- `D-11` — Environment validation is a pure `parseEnv(raw)` factory; tests use controlled values and never read a real `.env`.
- `D-12` — Origin validation: exact `Origin`; if absent, derive from `Referer`; reject mutations when neither establishes an allowed origin. Tests and local dev configure trusted origins explicitly.
- `D-13` — Tests are written in every phase, not deferred.
- `D-14` — Deadline priority: secure core functionality and tests over optional polish or stretch features.
- `D-15` — CodeZero usage must be genuine and recorded honestly in `docs/code0-usage.md`.

## Phase 2 authentication (implemented)

- `D-16` — Registration creates an active account immediately and does not auto-login. OTP, email verification and password reset are planned, not implemented.
- `D-17` — Passwords use bcrypt cost 12. JWT access tokens are HS256, 15 minutes, pinned on both sign and verify. Custom claims are minimal: `sub`, `ver`, `jti` — no role, organization or platform claim.
- `D-18` — Refresh tokens are 48 random bytes, stored only as SHA-256 hashes, with 7-day expiry and 30-day post-event retention.
- `D-19` — Rotation: lease claim → preallocated successor id → encrypted envelope → successor record → conditional parent finalization. The envelope precedes the successor so crashes are recoverable.
- `D-20` — Delivery envelopes use AES-256-GCM with env-only active/previous key ids. Plaintext tokens and keys are never stored or logged.
- `D-21` — `purgeAt` TTL is housekeeping only; auth and reuse decisions always use application timestamps.
- `D-22` — Legitimate refresh races inside the 30s grace window receive `REFRESH_RACE` or are recovered from the envelope without family revocation. Reuse after the window, a revoked successor/family, or an auth-tag failure revokes the family and increments `tokenVersion`.
- `D-23` — Fingerprint mismatch inside the grace window is logged but not punitive; IP changes from mobile networks, NAT or VPNs are not proof of theft.
- `D-24` — Missing encryption key is a retryable 503, not token theft. Auth-tag failure is a security failure.
- `D-25` — Jest requires a static `os` runtime adapter for MongoDB client metadata; configured in the test DB helper (`D-06`).
- `D-26` — Hardening: envelopes carry `familyId`; revocation deletes envelopes by family and re-queries after the update. Rotation rechecks parent/family state before successor creation and finalization and revokes orphan successors. Reconciliation decrypts envelopes first, skips when keys are unavailable, and treats auth failures as family revocations. Reconciliation reruns on MongoDB reconnection with non-overlapping execution.
- `D-27` — Auth rate limits are separate and env-configurable; successful logins do not consume the failed-login allowance; failed logins are keyed by HMAC of the normalized email. Unknown users perform a dummy bcrypt comparison.
- `D-28` — Cookie `maxAge` is derived from `REFRESH_TOKEN_TTL_MS`; previous encryption key and key id must be configured together.

## Phase 3 models and indexes (implemented)

- `D-29` — Canonical organization membership roles are exactly uppercase `OWNER`, `ADMIN`, `REPORTER`. `TECHNICIAN` is a registration path represented by `TechnicianProfile`, not a membership role; `SUPER_ADMIN` is represented separately by `PlatformAdmin`; `users` has no organization or role field.
- `D-30` — Organization status: `ACTIVE`, `ARCHIVED`. Membership status: `ACTIVE`, `REMOVED`. Removal is soft; invitation acceptance/direct join may reactivate a `REMOVED` membership.
- `D-31` — Organization visibility: `PUBLIC`, `PRIVATE`. Joining settings: `directJoiningEnabled`, `requireJoinCode`, hashed `joinCodeHash` (`select: false`) and `joinCodeRotatedAt`; a PRIVATE organization cannot allow code-free direct joining.
- `D-32` — Invitation statuses: `PENDING`, `ACCEPTED`, `REJECTED`, `REVOKED`, `EXPIRED`; invitational roles are `ADMIN` and `REPORTER` only (`INVITABLE_ROLES`). Invitations store only `tokenHash` with a 7-day expiry.
- `D-33` — AdminJoinRequest statuses: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`.
- `D-34` — PlatformAdmin statuses: `ACTIVE`, `REVOKED`. TechnicianProfile verification: `PENDING_VERIFICATION`, `VERIFIED`, `SUSPENDED`; availability: `AVAILABLE`, `UNAVAILABLE`.
- `D-35` — Organization slugs are server-generated with a random suffix, unique and immutable; duplicate slugs are retried with a bounded attempt count. Transfer-lock fields are internal and excluded from public responses.
- `D-36` — `AuditLog` (organization-scoped) and `PlatformAuditLog` (platform-scoped) are separate collections with separate action/target enums. Both are application-level append-only: no `updatedAt`, no update/delete endpoints or methods, and Mongoose hooks reject mutation.
- `D-37` — Critical indexes cover users, refresh tokens, delivery envelopes, organizations, memberships (`organizationId + userId` unique and partial unique active `OWNER`), invitations (unique `tokenHash` and partial unique pending email), admin join requests, platform admins, platform audit logs, technician profiles and audit logs.
- `D-38` — Index verification reads existing definitions first, refuses conflicting indexes, never drops/replaces indexes, and throws visibly on missing or misconfigured critical indexes.

## Phase 3 organization, membership and invitations (implemented)

- `D-39` — Organization creation is transactional: organization, OWNER membership and `organization.created` audit commit or roll back together.
- `D-40` — Organization listing includes only ACTIVE organizations with an ACTIVE membership for the authenticated user; `GET /api/organizations/discover` returns only ACTIVE + PUBLIC organizations.
- `D-41` — Organization updates allow name, type, description, address, city, state and pinCode for Owners and Admins; joining settings and join codes are Owner-only; archival is Owner-only.
- `D-42` — Membership removal is soft via `REMOVED`; target Owners cannot be removed or demoted through ordinary endpoints, and the last active Owner cannot be removed. Admins may only assign `REPORTER` and cannot modify another Admin.
- `D-43` — Ownership transfer is serialized with an organization lock and performed in one transaction; previous Owner becomes Admin.
- `D-44` — Invitation creation expires stale PENDING invitations before duplicate checks. Acceptance requires authenticated email match, validates expiry and active organization, atomically claims PENDING, and creates or reactivates exactly one membership.
- `D-45` — Raw invitation tokens are returned once only when `NODE_ENV !== 'production'`; `tokenHash` is never returned. In production the raw token is not returned; email delivery is a planned future integration (`P-10`, `P-12`), not yet implemented.
- `D-46` — Audit records are written only through the central audit services and are protected by Mongoose append-only hooks.
- `D-47` — `npm run verify:transactions --workspace server` verifies the configured `MONGODB_URI` deployment supports commit and rollback.

## Phase 3 platform, technicians, registration and joining (implemented)

- `D-48` — Platform Super Admin bootstrap is CLI-only (`npm run bootstrap:super-admin --workspace server`), requires `--email=` or `SUPER_ADMIN_EMAIL`, full validated env, a live database with verified indexes, and an existing active user. It creates/reactivates a `PlatformAdmin` and writes `platform_admin.granted` to `PlatformAuditLog` in one transaction. No HTTP route grants or revokes platform privileges.
- `D-49` — All `/api/platform/**` routes require an ACTIVE `PlatformAdmin` record; technician verify/suspend are platform actions independent of organization roles and are recorded in `PlatformAuditLog`.
- `D-50` — A technician needs no organization membership; profile creation always starts at `PENDING_VERIFICATION`. Only active Platform Super Admins can verify (`PENDING_VERIFICATION` → `VERIFIED`) or suspend (`VERIFIED`/`PENDING_VERIFICATION` → `SUSPENDED`). A SUSPENDED technician may request reverification. The implemented organization-facing directory lists only `VERIFIED` + `AVAILABLE` profiles; this is distinct from the planned issue-level technician visibility (`P-01`).
- `D-51` — Four registration paths (`OWNER`, `ADMIN`, `REPORTER`, `TECHNICIAN`) share one transactional `POST /api/auth/register`. OWNER creates User + Organization + OWNER membership; ADMIN creates a PENDING AdminJoinRequest; TECHNICIAN creates a PENDING profile. Registration does not auto-login; JWT stays minimal (`sub`, `ver`, `jti`) and `/api/auth/me` derives capabilities from MongoDB. Reporter organization selection is governed by `D-54`.
- `D-52` — Admin join requests are created by ADMIN registration or an authenticated request; only an Owner reviews them (self-review forbidden), and approval transactionally creates/upgrades an ADMIN membership.
- `D-53` — Join codes are 8 characters, stored only as a SHA-256 hash and verified with a constant-time comparison. The raw code is returned once at creation/rotation; hashes never appear in responses. Only Owners change joining settings or rotate codes.

## Reporter organization selection (implemented)

- `D-54` — **Reporter registration requires organization selection.** Every Reporter account belongs to an organization, avoiding incomplete onboarding and ambiguous account state. `organizationId` is required by `reporterRegisterSchema`, and `authService.register` always joins through the existing organization joining service: the organization must exist and be ACTIVE, direct joining must be enabled, and a valid join code is required when `requireJoinCode` is set. User and REPORTER Membership are created in one transaction with rollback on any failure; the membership role is always `REPORTER`. Missing/invalid organization IDs fail with `VALIDATION_ERROR`, and invalid/archived organizations, disabled joining and missing/invalid join codes fail safely without persisting a User. Registration does not auto-login. Frontend organization discovery/selection remains a future Batch 9 concern; the backend contract is fully enforced.

## Phase 4 — Core Issue Management (implemented)

- `D-55` — **Issue model and numbering.** `Issue` stores organizationId, an organization-unique numeric `issueNumber`, title, description, controlled category/priority/status, reporterId, assignedTechnicianId (TechnicianProfile reference), optional dueDate/location, resolvedAt/closedAt and internal status/assignment history. Indexes are organization-scoped and list queries are paginated.
- `D-56` — **Issue permissions.** Owners/Admins may view all organization issues, update details, assign technicians and change status; Reporters may create issues and view only their own; technicians have no membership and access only issues assigned to their global profile; Platform Super Admins gain no automatic issue access.
- `D-57` — **Assignment.** Only Owners/Admins assign or reassign, and only a `VERIFIED` + `AVAILABLE` TechnicianProfile may be assigned at operation time (`TECHNICIAN_NOT_ELIGIBLE` otherwise). Assignment changes are recorded in internal `assignmentHistory` for a future activity timeline; no technician membership is created.
- `D-58` — **Lifecycle.** Transitions are backend-validated: `OPEN → ACKNOWLEDGED → IN_PROGRESS → ON_HOLD → IN_PROGRESS → RESOLVED → CLOSED`, plus reopen `RESOLVED/CLOSED → IN_PROGRESS` by Owners/Admins with an optional reason and retained assignee. Invalid transitions return `INVALID_STATUS_TRANSITION`; `resolvedAt`/`closedAt` and `statusHistory` are maintained consistently.

- `D-59` — **Issue search, filters and technician status.** Organization issue lists support validated `q`, status, priority, category, assigned technician and unassigned filters with pagination; frontend filters are persisted in the URL. An assigned technician may mark only their own `IN_PROGRESS` issue `RESOLVED`; no other transition or issue access is granted. Reassignment and closing require UI confirmation.

## Phase 5 — Batch 5.1: Issue comments (implemented)

- `D-60` — **Comment model and validation.** `IssueComment` stores organizationId, issueId, authorId, a display-only `authorRole`, trimmed `content`, `editedAt` and timestamps. Content is validated with Zod strict objects to 1–2000 characters, rejecting empty/whitespace-only values and client-supplied identity or scope fields. Indexes cover organization + issue + createdAt, issue + createdAt and organization + createdAt. No attachments are added in this batch.
- `D-61` — **Comment permissions.** Owners/Admins may view and add comments on all organization issues; Reporters only on issues they reported; Technicians only on issues assigned to their global profile and without any Membership. Every operation re-validates issue access. Identity comes from the authenticated user, ownership checks use `authorId`, and `authorRole` is display-only and never an authorization input. Platform Super Admins gain no automatic discussion access.
- `D-62` — **Comment endpoints and error handling.** Organization members use `/api/organizations/:organizationId/issues/:issueId/comments[/:commentId]`; technicians use `/api/technician/issues/:issueId/comments[/:commentId]`. Listing is paginated and oldest-first; create returns 201, update/delete return 200, and the existing error envelope is used with 400 validation, 401 unauthenticated, 403 forbidden/not-own and 404 for missing issues/comments. Cross-organization and cross-issue comment IDs are not accessible.
- `D-63` — **Frontend discussion UI.** A shared `CommentSection` is rendered in `IssueDetailPage` and in the technician assigned-issue detail view. It shows author, content, timestamp and edited state, supports add/edit/delete with confirmation, limits content length, blocks duplicate submits, exposes actions only to the author, preserves typed content on failure and maps API errors to clear user-facing messages. The activity timeline, notifications, attachments and redesign are outside this batch (`D-64`–`D-66` add only the timeline).

## Phase 5 — Batch 5.2: Activity timeline (implemented)

- `D-64` — **History data source.** The timeline reads the existing embedded `Issue.statusHistory` and `Issue.assignmentHistory` arrays; no new model, collection, generic audit log or duplicate write path is introduced. Both arrays are projected into one oldest-first timeline with deterministic tie-breaking, and actor/technician display names are resolved only for the requested page with bounded lookups and ID fallbacks.
- `D-65` — **Activity access rules.** `GET /api/organizations/:organizationId/issues/:issueId/activities` and `GET /api/technician/issues/:issueId/activities` reuse the comment authorization pipelines: Owners/Admins read any organization issue, Reporters only their own issues, Technicians only assigned issues without Membership, and Platform Super Admins gain no automatic access. Identity comes from the authenticated context; client-supplied actor IDs or roles are never used. Organization isolation, missing/deleted issues and invalid pagination use the existing error envelope.
- `D-66` — **Frontend timeline.** A read-only `ActivityTimeline` is rendered in `IssueDetailPage` and in the technician assigned-issue detail view without changing the comments section. It distinguishes status and assignment entries, shows actor, timestamp and previous/new values, supports load-more pagination, loading/empty states and friendly errors with retry, and never fabricates local entries.

## Phase 6 — Issue soft deletion & Recycle Bin (implemented)

- `D-67` — **Soft deletion instead of immediate removal.** Deleting an issue (`POST /api/organizations/:organizationId/issues/:issueId/delete`) sets `deletedAt` and `deletedBy` on `Issue` rather than removing the document immediately. Soft-deleted issues (`deletedAt !== null`) are excluded from normal organization and assigned-technician lists and return `404 NOT_FOUND` on detail, update, assignment, status, comment and activity requests, while preserving the issue, embedded history and comments for recovery.
- `D-68` — **OWNER/ADMIN-only Recycle Bin access.** Soft deletion, Recycle Bin listing (`GET /api/organizations/:organizationId/recycle-bin`), restoration and permanent deletion are restricted to active `OWNER` and `ADMIN` members of the target organization. `REPORTER` members, `TECHNICIAN` profiles (no membership) and `PlatformAdmin` users without active `OWNER`/`ADMIN` membership receive `403 FORBIDDEN`. Reporter-scoped soft delete/restore remains a planned extension (`P-04`).
- `D-69` — **Restore and permanent deletion lifecycle.** Restoring (`POST .../recycle-bin/:issueId/restore`) requires `deletedAt !== null` in the target organization and clears `deletedAt`/`deletedBy` back to `null`, returning the issue to active listings with history and comments intact. Permanent deletion (`DELETE .../recycle-bin/:issueId`) is permitted only on already soft-deleted issues; targeting an active, missing or cross-organization issue returns `404 NOT_FOUND`.
- `D-70` — **Transactional permanent deletion of issues and comments.** `permanentlyDeleteIssue` runs inside `withTransaction`, deleting all `IssueComment` documents for `{ issueId, organizationId }` and the `Issue` document atomically so no orphaned comments or partial deletions remain.
- `D-71` — **Monotonic per-organization issue numbering.** `Organization.issueCounter` (internal, never exposed by `toPublic()`) is incremented atomically (`$inc: { issueCounter: 1 }`) inside the `createIssue` transaction. Issue numbers are strictly monotonic per organization and are never reused after permanent deletion.

## Planned decisions — future phases (not implemented)

| ID     | Decision                                | Planned default                                                                                                                 |
| ------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `P-01` | Technician visibility (issues)          | Planned: assigned + unassigned issues and technician issue creation. Batch 4.1 implements assigned-only access (`D-56`).        |
| `P-02` | Technician reassignment (issues)        | Strictly Owner/Admin — implemented by `D-57` (retained for traceability)                                                        |
| `P-03` | Reopen                                  | Planned: assigned-technician reopen and mandatory reason. Owner/Admin reopen from `RESOLVED`/`CLOSED` is implemented by `D-58`. |
| `P-04` | Reporter delete/restore                 | Only own issues while `open`; recycle bin shows own deleted issues                                                              |
| `P-05` | Upvote                                  | Removable toggle, one per user, informational only                                                                              |
| `P-06` | Analytics visibility                    | Owner/Admin only                                                                                                                |
| `P-07` | Activity on permanent deletion          | Retain immutable logs; delete operational records only                                                                          |
| `P-08` | Attachments                             | Direct signed upload; 10 MB per file, 10 files per issue; JPEG, PNG, WebP, PDF                                                  |
| `P-09` | Resolution note                         | Planned: required on the `RESOLVED` transition only (not implemented in Batch 4.1)                                              |
| `P-10` | Email provider                          | Resend behind `config/emailProvider.js`; swappable in one file (not yet present)                                                |
| `P-11` | Outbox processor                        | Render Cron Job calling a secret-guarded endpoint; no Redis and no separate worker service                                      |
| `P-12` | Invitation token in outbox              | Encrypted in outbox payload, redacted from logs, cleared after successful delivery                                              |
| `P-13` | WorkAssignment, notifications           | Planned future scope; issue comments are now implemented by `D-60`–`D-63` (`IssueComment` model, endpoints and UI)              |
| `P-14` | OTP, email verification, password reset | Deferred stretch features; no placeholder fields or disabled checks exist                                                       |

`P-01` concerns issue-level technician visibility only; it does not change the implemented global technician directory rule in `D-50`.
