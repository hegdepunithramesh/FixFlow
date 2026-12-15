# FixFlow API

JSON request bodies and JSON responses are used where appropriate; endpoints returning `204 No Content` (`POST /api/auth/logout`, `POST /api/auth/logout-all`) have no response body. JSON error responses use:

```json
{ "success": false, "error": { "code": "CODE", "message": "Message" } }
```

Successful JSON responses use `{ "success": true, "data": { ... } }`. Common codes: `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `BAD_REQUEST`, `NOT_READY`, `RATE_LIMITED`, `ACCOUNT_DISABLED`, `ORGANIZATION_ARCHIVED`, `LAST_OWNER`, `INVITATION_INVALID`, `JOIN_CODE_INVALID`, `JOIN_NOT_ALLOWED`, `INVALID_STATUS_TRANSITION`, `TECHNICIAN_NOT_ELIGIBLE`, `SERVICE_UNAVAILABLE`, `INTERNAL`.

## Cross-cutting rules

- `/api/**` is gated by readiness while the application is not ready (503 `NOT_READY`) and requires an allowed Origin/Referer on mutations. Health endpoints are outside these checks.
- Missing or invalid bearer credentials produce **401 `UNAUTHENTICATED`**; a disabled account produces **403 `ACCOUNT_DISABLED`**. An authenticated caller without an ACTIVE membership or the required role produces **403 `FORBIDDEN`**; on `/api/platform/**`, an authenticated caller without an ACTIVE `PlatformAdmin` record also produces **403 `FORBIDDEN`**.
- Five access categories exist: `OWNER`, `ADMIN` and `REPORTER` are organization membership roles resolved per requested organization; `TECHNICIAN` is a global `TechnicianProfile` and not an organization role; `SUPER_ADMIN` is represented by an active `PlatformAdmin` record.
- Access tokens are HS256 with minimal claims `sub`, `ver`, `jti` (15 min); refresh tokens are the opaque cookie `fixflow_refresh` scoped to `/api/auth`. Registration never issues tokens or logs a user in.
- There is **no** public Super Admin registration/bootstrap/grant endpoint. Platform privileges are granted only by the CLI `npm run bootstrap:super-admin --workspace server`.

## Health

| Method | URL       | Auth | Purpose                                         |
| ------ | --------- | ---- | ----------------------------------------------- |
| GET    | `/health` | No   | Process liveness                                |
| GET    | `/ready`  | No   | MongoDB connected and critical indexes verified |

## Authentication

| Method | URL                    | Auth           | Notes                                |
| ------ | ---------------------- | -------------- | ------------------------------------ |
| POST   | `/api/auth/register`   | No             | Four onboarding paths; no auto-login |
| POST   | `/api/auth/login`      | No             | Issues access token + refresh cookie |
| POST   | `/api/auth/refresh`    | Refresh cookie | Rotates the token family             |
| POST   | `/api/auth/logout`     | Refresh cookie | Revokes current family; 204          |
| POST   | `/api/auth/logout-all` | Bearer         | Revokes all user families; 204       |
| GET    | `/api/auth/me`         | Bearer         | Capabilities derived from MongoDB    |

`POST /api/auth/register` body is a Zod discriminated union on `onboardingPath` with four variants:

- `OWNER`: `{ onboardingPath, name, email, phone, password, organization: { name, type, description?, address, city, state, pinCode, visibility?, joining? } }` — creates User, Organization and OWNER membership transactionally; may return a generated join code.
- `ADMIN`: `{ onboardingPath: 'ADMIN', name, email, phone, password, organizationId, reason? }` — creates a PENDING `AdminJoinRequest`; no membership until an Owner approves it.
- `REPORTER` (decision `D-54`): `{ onboardingPath: 'REPORTER', name, email, phone?, password, organizationId, joinCode? }` — `organizationId` is **mandatory**; the selected organization must exist, be ACTIVE and permit joining under its `directJoiningEnabled` / `requireJoinCode` settings, and a valid `joinCode` is required when configured. User and REPORTER Membership are created in one transaction with rollback on failure, and there is no organization-free Reporter path. A missing/invalid `organizationId` returns `VALIDATION_ERROR`; nonexistent, archived, joining-disabled and bad-code cases return `NOT_FOUND`, `ORGANIZATION_ARCHIVED`, `JOIN_NOT_ALLOWED` and `JOIN_CODE_INVALID` respectively. When `onboardingPath` is omitted the server defaults it to `REPORTER`, so `organizationId` is still required.
- `TECHNICIAN`: `{ onboardingPath: 'TECHNICIAN', name, email, phone, password, specializations, skills?, experienceYears, description, currentLocation, serviceAreas }` — creates a PENDING_VERIFICATION `TechnicianProfile`.

`GET /api/auth/me` returns the safe user plus `capabilities: { isPlatformAdmin, technicianProfile | null, memberships: [{ organizationId, role }] }`.

**Post-registration journey:** registration does not create a session; the client signs in through `POST /api/auth/login`, receiving an in-memory access token and the httpOnly refresh cookie. In the Reporter flow the user selects an organization and completes joining during registration (`D-54`); no organization-free Reporter account is created.

## Organizations

| Method | URL                                                   | Auth          | Body / query                                                                              |
| ------ | ----------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| GET    | `/api/organizations/discover`                         | No            | `page, limit, q?, type?, city?, state?` — ACTIVE + PUBLIC only                            |
| POST   | `/api/organizations`                                  | Authenticated | `{ name, type?, description?, address?, city?, state?, pinCode?, visibility?, joining? }` |
| GET    | `/api/organizations`                                  | Authenticated | `page, limit` — organizations with an ACTIVE membership                                   |
| POST   | `/api/organizations/:organizationId/join`             | Authenticated | `{ joinCode? }` — joins as REPORTER; requires code when configured                        |
| GET    | `/api/organizations/:organizationId`                  | Active member | —                                                                                         |
| PATCH  | `/api/organizations/:organizationId`                  | OWNER/ADMIN   | `{ name?, type?, description?, address?, city?, state?, pinCode? }`                       |
| PATCH  | `/api/organizations/:organizationId/joining`          | OWNER         | `{ visibility?, directJoiningEnabled?, requireJoinCode? }`                                |
| POST   | `/api/organizations/:organizationId/join-code/rotate` | OWNER         | —                                                                                         |
| GET    | `/api/organizations/:organizationId/audit-logs`       | OWNER         | `page, limit`                                                                             |
| POST   | `/api/organizations/:organizationId/archive`          | OWNER         | —                                                                                         |

Joining policy: direct joining must be enabled (`directJoiningEnabled`); when `requireJoinCode` is set a valid code is mandatory; a PRIVATE organization cannot allow code-free direct joining and is excluded from public discovery (it is joinable only by invitation or an explicitly shared valid code). `requireJoinCode` itself requires direct joining to be enabled. Invalid, archived or joining-disabled organizations and missing/invalid codes fail safely with `JOIN_NOT_ALLOWED`, `JOIN_CODE_INVALID` or `ORGANIZATION_ARCHIVED`.

Public discovery is intentionally unauthenticated so the registration page can list discoverable organizations; PRIVATE and ARCHIVED organizations remain excluded. Joining settings and join-code rotation are Owner-only. Join-code hashes and internal transfer-lock fields are never returned; the raw join code is returned once when created or rotated.

## Memberships

| Method | URL                                                     | Auth          | Body                        |
| ------ | ------------------------------------------------------- | ------------- | --------------------------- |
| GET    | `/api/organizations/:organizationId/members`            | Active member | `page, limit`               |
| PATCH  | `/api/organizations/:organizationId/members/:userId`    | OWNER/ADMIN   | `{ role: ADMIN\|REPORTER }` |
| DELETE | `/api/organizations/:organizationId/members/:userId`    | OWNER/ADMIN   | —                           |
| POST   | `/api/organizations/:organizationId/ownership-transfer` | OWNER         | `{ newOwnerUserId }`        |

`OWNER` cannot be assigned via role change, cannot be demoted or removed through member management, and the last active Owner cannot be removed. Admins may only assign `REPORTER` and cannot modify another Admin.

## Admin join requests

| Method | URL                                                                    | Auth                          | Body / query           |
| ------ | ---------------------------------------------------------------------- | ----------------------------- | ---------------------- |
| POST   | `/api/organizations/:organizationId/admin-requests`                    | Authenticated                 | `{ reason? }`          |
| GET    | `/api/organizations/:organizationId/admin-requests`                    | OWNER                         | `status?, page, limit` |
| POST   | `/api/organizations/:organizationId/admin-requests/:requestId/approve` | OWNER                         | `{ reviewNote? }`      |
| POST   | `/api/organizations/:organizationId/admin-requests/:requestId/reject`  | OWNER                         | `{ reviewNote? }`      |
| GET    | `/api/admin-requests/me`                                               | Authenticated                 | `page, limit`          |
| POST   | `/api/admin-requests/:requestId/cancel`                                | Authenticated, requester only | —                      |

Statuses: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`. Only an Owner may approve/reject (self-review forbidden); approval transactionally creates or upgrades an ADMIN membership.

## Invitations

| Method | URL                                                            | Auth                          | Body / query                       |
| ------ | -------------------------------------------------------------- | ----------------------------- | ---------------------------------- |
| POST   | `/api/organizations/:organizationId/invitations`               | OWNER                         | `{ email, role: ADMIN\|REPORTER }` |
| GET    | `/api/organizations/:organizationId/invitations`               | OWNER                         | `page, limit`                      |
| DELETE | `/api/organizations/:organizationId/invitations/:invitationId` | OWNER                         | —                                  |
| POST   | `/api/invitations/accept`                                      | Authenticated, matching email | `{ token }`                        |
| POST   | `/api/invitations/reject`                                      | Authenticated, matching email | `{ token }`                        |

Creation, listing and revocation are Owner-only; `ADMIN` and `REPORTER` are the only invitational roles (`OWNER` and `TECHNICIAN` cannot be invited). Only `tokenHash` is stored, with a 7-day expiry; acceptance validates the authenticated email and claims the invitation atomically. Raw tokens are returned once only outside production; `tokenHash` is never returned. Production email delivery is planned, not implemented.

## Technicians (organization-facing)

| Method | URL                                          | Auth          | Body / query                                                                                                          |
| ------ | -------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/technicians`                           | Authenticated | `specialization?, serviceArea?, city?, state?, q?, page, limit`                                                       |
| POST   | `/api/technicians/profile`                   | Authenticated | Profile fields (specializations, skills?, experienceYears, description, currentLocation, serviceAreas, availability?) |
| GET    | `/api/technicians/profile/me`                | Authenticated | —                                                                                                                     |
| PATCH  | `/api/technicians/profile/me`                | Authenticated | Editable profile fields                                                                                               |
| POST   | `/api/technicians/profile/me/reverification` | Authenticated | SUSPENDED profiles only → PENDING_VERIFICATION                                                                        |

The directory lists only `VERIFIED` + `AVAILABLE` profiles. Profiles start at `PENDING_VERIFICATION`; technicians cannot edit their verification status.

## Platform administration

All routes below require Bearer authentication **and** an active `PlatformAdmin` record (otherwise 403 `FORBIDDEN`).

| Method | URL                                               | Auth                        | Body / query                                                       |
| ------ | ------------------------------------------------- | --------------------------- | ------------------------------------------------------------------ |
| GET    | `/api/platform/technicians`                       | Active Platform Super Admin | `verificationStatus?, specialization?, availability?, page, limit` |
| GET    | `/api/platform/technicians/:technicianId`         | Active Platform Super Admin | —                                                                  |
| POST   | `/api/platform/technicians/:technicianId/verify`  | Active Platform Super Admin | — (PENDING_VERIFICATION → VERIFIED)                                |
| POST   | `/api/platform/technicians/:technicianId/suspend` | Active Platform Super Admin | `{ reason }` (VERIFIED/PENDING → SUSPENDED)                        |
| GET    | `/api/platform/stats`                             | Active Platform Super Admin | —                                                                  |
| GET    | `/api/platform/audit-logs`                        | Active Platform Super Admin | `page, limit`                                                      |

Platform actions are recorded in `PlatformAuditLog`, separate from the organization `AuditLog` (`GET /api/organizations/:organizationId/audit-logs`). Both are append-only.

## Issues (organization members)

All routes below require an ACTIVE membership for `:organizationId`; roles are resolved from that membership by the backend.

| Method | URL                                                         | Auth                 | Body / query                                                                         |
| ------ | ----------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------ |
| POST   | `/api/organizations/:organizationId/issues`                 | OWNER/ADMIN/REPORTER | `{ title, description, category, priority?, dueDate?, location? }`                   |
| GET    | `/api/organizations/:organizationId/issues`                 | OWNER/ADMIN/REPORTER | `page, limit, q?, status?, category?, priority?, assignedTechnicianId?, unassigned?` |
| GET    | `/api/organizations/:organizationId/issues/:issueId`        | OWNER/ADMIN/REPORTER | —                                                                                    |
| PATCH  | `/api/organizations/:organizationId/issues/:issueId`        | OWNER/ADMIN          | `{ title?, description?, category?, priority?, dueDate?, location? }`                |
| POST   | `/api/organizations/:organizationId/issues/:issueId/assign` | OWNER/ADMIN          | `{ technicianId }` (global TechnicianProfile id)                                     |
| PATCH  | `/api/organizations/:organizationId/issues/:issueId/status` | OWNER/ADMIN          | `{ status, reason? }`                                                                |
| POST   | `/api/organizations/:organizationId/issues/:issueId/delete` | OWNER/ADMIN          | — (soft-deletes the issue)                                                           |

`category` is one of `ELECTRICAL`, `PLUMBING`, `NETWORK`, `MAINTENANCE`, `CLEANING`, `SECURITY`, `OTHER`; `priority` is `LOW`, `MEDIUM`, `HIGH`, `URGENT`; `status` is `OPEN`, `ACKNOWLEDGED`, `IN_PROGRESS`, `ON_HOLD`, `RESOLVED`, `CLOSED`. `q` searches issue number (with or without `#`) and title; `assignedTechnicianId` filters by profile id and `unassigned=true|false` filters unassigned/assigned issues. Invalid pagination or filter values return `400 VALIDATION_ERROR`. Reporters can create issues and see only their own; cross-organization issue access returns 404. `PATCH` cannot change reporter, organization, status or assignment.

Assignment requires the referenced profile to be `VERIFIED` and `AVAILABLE` at operation time (`409 TECHNICIAN_NOT_ELIGIBLE`); a profile alone never grants organization access. Valid transitions are `OPEN → ACKNOWLEDGED → IN_PROGRESS → ON_HOLD → IN_PROGRESS → RESOLVED → CLOSED`, with reopen via `RESOLVED/CLOSED → IN_PROGRESS` (Owner/Admin only). Invalid transitions return `409 INVALID_STATUS_TRANSITION`. `resolvedAt` and `closedAt` are set and cleared consistently; status and assignment changes are stored internally for a future activity timeline.

## Recycle Bin (soft-deleted issues)

Soft-deleting an issue sets `deletedAt`/`deletedBy` on the issue document instead of removing it. The document, its embedded status/assignment history and its comments are preserved. A soft-deleted issue is excluded from every normal surface: organization issue lists and details, assigned-technician lists and details, and comment/activity access (all return `404 NOT_FOUND`).

| Method | URL                                                               | Auth        | Body / query  |
| ------ | ----------------------------------------------------------------- | ----------- | ------------- |
| GET    | `/api/organizations/:organizationId/recycle-bin`                  | OWNER/ADMIN | `page, limit` |
| POST   | `/api/organizations/:organizationId/recycle-bin/:issueId/restore` | OWNER/ADMIN | —             |
| DELETE | `/api/organizations/:organizationId/recycle-bin/:issueId`         | OWNER/ADMIN | —             |

- `GET .../recycle-bin` lists only soft-deleted issues of the caller's organization, most recently deleted first (`deletedAt` descending). Each item is `{ id, organizationId, issueNumber, title, deletedAt, deletedBy, deletedByUser: { id, name } | null }`, paginated as `{ items, page, limit, total, totalPages }`. Only validated `page` (≥ 1) and `limit` (≤ 100, default 20) are accepted.
- `POST .../recycle-bin/:issueId/restore` clears `deletedAt`/`deletedBy`, making the issue visible in normal listings again with its history and comments intact. It returns `200` with the full issue view. Restoring an active, missing or other-organization issue returns `404 NOT_FOUND`.
- `DELETE .../recycle-bin/:issueId` permanently removes a soft-deleted issue **and its comments** in one transaction. It returns `200` with `{ issue: { id, issueNumber, title } }`. Permanent deletion of an active, missing or other-organization issue returns `404 NOT_FOUND`. There is no undo.
- Authorization is always derived from the caller's ACTIVE membership in the addressed organization: `REPORTER` members, technicians (who have no membership) and Platform Super Admins without membership receive `403 FORBIDDEN`. Organization and issue IDs supplied by the client are never trusted beyond scoping the lookup.
- Issue numbers are allocated from a monotonic per-organization counter (`Organization.issueCounter`), so a number is never reused even after permanent deletion.

## Issue comments (organization members)

All routes require an ACTIVE membership for `:organizationId`; the role is resolved from that membership by the backend. Technicians (no membership) and Platform Super Admins without membership receive `403 FORBIDDEN`.

| Method | URL                                                                      | Auth                 | Body / query  |
| ------ | ------------------------------------------------------------------------ | -------------------- | ------------- |
| GET    | `/api/organizations/:organizationId/issues/:issueId/comments`            | OWNER/ADMIN/REPORTER | `page, limit` |
| POST   | `/api/organizations/:organizationId/issues/:issueId/comments`            | OWNER/ADMIN/REPORTER | `{ content }` |
| PATCH  | `/api/organizations/:organizationId/issues/:issueId/comments/:commentId` | Comment author only  | `{ content }` |
| DELETE | `/api/organizations/:organizationId/issues/:issueId/comments/:commentId` | Comment author only  | —             |

Owners/Admins may view and add comments on any issue in their organization; Reporters may do so only on issues they reported. Only the authenticated author may edit or delete a comment. Access to the issue is re-validated on every operation: a missing or cross-organization issue returns `404 NOT_FOUND`, an unauthorized reporter returns `403 FORBIDDEN`, and editing/deleting another author's comment returns `403 FORBIDDEN`. A comment that does not belong to the addressed issue returns 404.

`content` is a trimmed string of 1–2000 characters (`400 VALIDATION_ERROR` for empty, whitespace-only, oversized or non-string values). Bodies are strict objects: client-supplied `authorId`, `authorRole`, `issueId` or `organizationId` are rejected. Identity and scope are derived from the authenticated server context; `authorRole` is a display-only snapshot and is never used for authorization. Listing is paginated (`page` ≥ 1, `limit` ≤ 100, defaults 1/20) and ordered oldest-first by `createdAt`/`_id`; the response is `{ items, page, limit, total, totalPages }`. Create returns `201` with `{ comment }`; update returns `200` with the updated `{ comment }` (including `editedAt`); delete returns `200` with `{ comment: { id } }`.

## Issues (assigned technicians)

These routes require authentication plus a `TechnicianProfile`; they return only issues assigned to that profile. A technician cannot use the organization-scoped routes above without a membership.

| Method | URL                                      | Auth                     | Body / query             |
| ------ | ---------------------------------------- | ------------------------ | ------------------------ |
| GET    | `/api/technician/issues`                 | Authenticated technician | `page, limit, status?`   |
| GET    | `/api/technician/issues/:issueId`        | Authenticated technician | —                        |
| PATCH  | `/api/technician/issues/:issueId/status` | Authenticated technician | `{ status: 'RESOLVED' }` |

An assigned technician may mark only their own `IN_PROGRESS` issue `RESOLVED`; other transitions return `409 INVALID_STATUS_TRANSITION` and arbitrary status values return `400`. Unassigned or unrelated issues return 404. A Platform Super Admin gains no automatic issue access.

## Issue comments (assigned technicians)

These routes require authentication plus a `TechnicianProfile`; no organization membership is needed. They expose comments only on issues assigned to that profile.

| Method | URL                                                   | Auth                     | Body / query  |
| ------ | ----------------------------------------------------- | ------------------------ | ------------- |
| GET    | `/api/technician/issues/:issueId/comments`            | Authenticated technician | `page, limit` |
| POST   | `/api/technician/issues/:issueId/comments`            | Authenticated technician | `{ content }` |
| PATCH  | `/api/technician/issues/:issueId/comments/:commentId` | Comment author only      | `{ content }` |
| DELETE | `/api/technician/issues/:issueId/comments/:commentId` | Comment author only      | —             |

An unassigned or unrelated issue returns `404 NOT_FOUND`; a user without a TechnicianProfile returns `403 FORBIDDEN`. Validation, pagination, ordering, response shapes, status codes and author-only edit/delete rules match the organization-member comment endpoints above. Comments created through these routes carry the issue's `organizationId`, so a technician cannot post into another organization by choosing an ID.

## Issue activity (organization members)

Read-only; requires an ACTIVE membership for `:organizationId`, with the role resolved from that membership. The response is sourced from the issue's existing `statusHistory` and `assignmentHistory` arrays — no activity record is written by this endpoint.

| Method | URL                                                             | Auth                 | Query         |
| ------ | --------------------------------------------------------------- | -------------------- | ------------- |
| GET    | `/api/organizations/:organizationId/issues/:issueId/activities` | OWNER/ADMIN/REPORTER | `page, limit` |

Owners/Admins may read activity for any issue in their organization; Reporters only for issues they reported (another reporter's issue returns `403 FORBIDDEN`). A missing or cross-organization issue returns `404 NOT_FOUND`; a Platform Super Admin without membership returns `403 FORBIDDEN`. Only validated `page` (≥ 1) and `limit` (≤ 100, default 20) are accepted; invalid values return `400 VALIDATION_ERROR`.

The response is `{ success: true, data: { items, page, limit, total, totalPages } }`, ordered oldest-first by `at`. Each item has `id`, `type` (`STATUS_CHANGE` or `ASSIGNMENT_CHANGE`), `at`, `actorId`, `actor` (`{ id, name }` or null), and either `fromStatus`/`toStatus`/`reason` for status changes or `action` (`ASSIGNED`/`REASSIGNED`), `previousTechnicianId`/`previousTechnician` and `technicianId`/`technician` for assignment changes. Names fall back to the stored ID when the referenced user or profile no longer exists. Listing is read-only: calling it repeatedly returns the same entries.

## Issue activity (assigned technicians)

Requires authentication plus a `TechnicianProfile`; no organization membership is needed. Only issues assigned to that profile are visible.

| Method | URL                                          | Auth                     | Query         |
| ------ | -------------------------------------------- | ------------------------ | ------------- |
| GET    | `/api/technician/issues/:issueId/activities` | Authenticated technician | `page, limit` |

Unassigned or unrelated issues return `404 NOT_FOUND`; a user without a TechnicianProfile returns `403 FORBIDDEN`. Response shape, ordering, item fields, pagination and error codes match the organization-member activity endpoint above.

## Transaction verification

```bash
npm run verify:transactions --workspace server
```

This connects to `MONGODB_URI`, creates a temporary `fixflow_transaction_check` collection, and verifies that a committed write is visible and an aborted write is rolled back. The integration suite additionally runs real transactions against a one-node WiredTiger `MongoMemoryReplSet` (MongoDB 8.0.4) started by `server/tests/helpers/testDb.js`.
    