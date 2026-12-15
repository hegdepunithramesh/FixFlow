### Assignment and lifecycle

Assignment and reassignment are Owner/Admin-only. At assignment time the backend verifies that the `TechnicianProfile` exists, is `VERIFIED` and is `AVAILABLE`; otherwise the request fails with `TECHNICIAN_NOT_ELIGIBLE`. A `VERIFIED` profile alone never grants organization access. Each assignment writes an internal `assignmentHistory` entry (actor, previous technician, action, timestamp), which the Batch 5.2 timeline exposes without creating duplicate records.

Status transitions are validated on the backend: `OPEN → ACKNOWLEDGED → IN_PROGRESS → ON_HOLD → IN_PROGRESS → RESOLVED → CLOSED`. Reopen is `RESOLVED → IN_PROGRESS` and `CLOSED → IN_PROGRESS`, Owner/Admin-only, with an optional reason; assignee is retained. Invalid transitions return `INVALID_STATUS_TRANSITION`. `resolvedAt` is set on `RESOLVED` and cleared on reopen; `closedAt` is set on `CLOSED` and cleared on reopen. Every change is recorded in `statusHistory`.

An assigned technician may also mark their own `IN_PROGRESS` issue `RESOLVED` through `/api/technician/issues/:issueId/status`; no other technician transition or issue access is permitted.

The frontend provides an issue list with search (issue number/title), status/priority/category/assignment filters, URL-persisted filter state, clear-filters and pagination; a create form; and a detail page with full issue information, permission-based assignment, category/priority editing and status actions. Reassignment and closing require confirmation. The technician assigned-issues view supports the resolve transition with confirmation.

## Phase 5 — Batch 5.1: Issue comments (implemented)

### Comment model

`IssueComment` stores `organizationId` → Organization, `issueId` → Issue, `authorId` → User, a display-only `authorRole` snapshot, `content`, `editedAt` and the standard `createdAt`/`updatedAt`. Every comment is created only after the backend resolves and authorizes the issue, so a comment can never be orphaned or placed in an organization other than the issue's own. Indexes cover `{ organizationId, issueId, createdAt }`, `{ issueId, createdAt }` and `{ organizationId, createdAt }` and are verified by `config/indexes.js`. No attachments are stored in this batch.

`authorRole` is captured server-side for historical display only (for example, to show that a message came from a technician). It is **never** used for authorization: ownership checks use `authorId`, and issue access is derived from the authenticated user's active membership or technician assignment.

Validation uses Zod strict objects with a trimmed content length of 1–2000 characters; whitespace-only comments are rejected. Client-supplied `authorId`, `authorRole`, `issueId` or `organizationId` fields are rejected as mass assignment.

### Permissions

Every operation re-validates issue access before touching a comment:

- `OWNER` / `ADMIN` — view and add comments on any issue in their organization; edit/delete only their own comments.
- `REPORTER` — view and add comments only on issues they reported; edit/delete only their own comments.
- `TECHNICIAN` — view, add, edit and delete their own comments only on issues assigned to their global `TechnicianProfile`; no organization Membership is required and organization-scoped comment routes return 403 for technicians.
- `SUPER_ADMIN` — no automatic access to organization discussions; the normal membership/assignment rules apply and a PlatformAdmin without membership gets 403.

Comment listing is paginated (`page`, `limit`) and ordered oldest-first (`createdAt`, `_id`). Missing or deleted issues return 404, a missing comment in the issue returns 404, and editing/deleting another author's comment returns 403. Identity and scope always come from the authenticated server context, never from the request body.

Comment routes reuse the two existing authorization pipelines: organization members use `authenticate → organizationContext → requireRoles`, and technicians use `authenticate → requireTechnicianProfile` with per-issue assignment checks in the service.

### Frontend

A shared `CommentSection` component is integrated into `IssueDetailPage` for organization members and into the assigned-issue detail view in `TechnicianIssuesPage` for technicians. It shows author name, content, timestamp and an edited indicator with clear separation between comments, supports adding, inline editing and confirmed deletion, hides actions for other authors, enforces the character limit with validation feedback, shows loading/empty states, and maps API failures (validation, forbidden, missing issue, network, server, expired session) to user-facing messages. Typed content is preserved when an operation fails, and duplicate submissions are blocked while a write is in flight.

## Phase 5 — Batch 5.2: Activity timeline (implemented)

### History data source

The timeline has **no new collection and no new write path**. It reads only the existing embedded `statusHistory` (`fromStatus`, `status`, `actorId`, `reason`, `at`) and `assignmentHistory` (`previousTechnicianId`, `technicianId`, `action`, `actorId`, `at`) arrays on `Issue`. The service projects both arrays into one list, sorts it oldest-first by `at` with deterministic tie-breaking, paginates the result and resolves actor/technician display names with two bounded lookups (only for the requested page). Deleted or renamed users/technicians fall back to their stored IDs. Because the arrays are unchanged, no duplicate activity records can be created by reading the timeline.

### Access rules and endpoints

`GET /api/organizations/:organizationId/issues/:issueId/activities` and `GET /api/technician/issues/:issueId/activities` reuse the same server-side authorization as comments: organization members use `authenticate → organizationContext → requireRoles`; technicians use `authenticate → requireTechnicianProfile` plus a per-issue assignment check. Owners/Admins may read activity for any organization issue, Reporters only for issues they reported, and Technicians only for issues assigned to their profile. Super Admins and other non-members get 403; cross-organization issue IDs get 404; missing/deleted issues get 404. Query strings accept only validated `page` and `limit`.

### Frontend

A read-only `ActivityTimeline` component is rendered in `IssueDetailPage` and in the technician assigned-issue detail view, alongside (not replacing) the comments section. Status changes and assignment changes use distinct labels and styling, show the actor name and a human-readable timestamp, and display `from → to` values (statuses, or previous/new technician with `Unassigned` where applicable) plus an optional status reason. It provides loading and empty states, load-more pagination, and friendly error messages with retry; it never synthesizes local entries from current issue state, so entries are not duplicated.

## Phase 6 — Issue soft deletion & Recycle Bin (implemented)

### Soft-deletion model and active-surface exclusion

`Issue` carries `deletedAt` (`Date`, default `null`) and `deletedBy` (`ObjectId` → `User`, default `null`), indexed by `{ organizationId: 1, deletedAt: -1 }`. `deletedAt: null` denotes an active issue.

Every normal issue query (`listIssues`, `findOrganizationIssue`, `listAssignedIssues`, `getAssignedIssue`, `changeAssignedIssueStatus`) as well as `comment.service.js` and `activity.service.js` filters for `deletedAt: null`. As a result, soft-deleted issues are excluded from organization and assigned-technician lists and return `404 NOT_FOUND` on detail, update, assignment, status-transition, comment, and activity requests, while the `Issue` document, its embedded `statusHistory`/`assignmentHistory`, and its `IssueComment` documents are preserved.

### Organization-scoped Recycle Bin and permissions

Soft deletion (`POST /api/organizations/:organizationId/issues/:issueId/delete`), Recycle Bin listing (`GET /api/organizations/:organizationId/recycle-bin`), restoration (`POST /api/organizations/:organizationId/recycle-bin/:issueId/restore`), and permanent deletion (`DELETE /api/organizations/:organizationId/recycle-bin/:issueId`) all run through `authenticate → organizationContext → requireRoles('OWNER', 'ADMIN')` and are guarded in `issue.service.js` via `assertOrganizationRole`.

- `OWNER` / `ADMIN` — may soft-delete active organization issues, list the organization Recycle Bin (paginated, ordered by `deletedAt` descending with `_id` tie-breaking, populating `deletedBy` display name), restore soft-deleted issues, and permanently delete soft-deleted issues.
- `REPORTER`, `TECHNICIAN` (no organization membership), and `SUPER_ADMIN` (`PlatformAdmin` without active `OWNER`/`ADMIN` membership) — receive `403 FORBIDDEN`.

### Restore, transactional permanent deletion, and monotonic numbering

- **Restore:** `restoreIssue` requires an existing soft-deleted issue (`deletedAt: { $ne: null }`) in the caller's organization (returning `404 NOT_FOUND` for active, missing, or cross-organization issues) and clears `deletedAt` and `deletedBy` to `null`, returning the issue to active listings with its history and comments intact.
- **Permanent deletion:** `permanentlyDeleteIssue` runs inside `withTransaction`: it verifies the issue exists in the organization with `deletedAt: { $ne: null }`, deletes all associated `IssueComment` documents (`{ issueId, organizationId }`), and deletes the `Issue` document atomically.
- **Monotonic issue numbering:** `Organization.issueCounter` (default `0`, internal, never exposed by `toPublic()`) is atomically incremented (`$inc: { issueCounter: 1 }`) inside the `createIssue` transaction. Because the counter never decrements, `issueNumber` values are strictly monotonic per organization and are never reused after permanent deletion.

### Frontend

`IssueDetailPage` exposes an Owner/Admin-only `Delete issue` action with confirmation that soft-deletes the issue and navigates back to the issue list. `RecycleBinPage` (`/organizations/:organizationId/recycle-bin`, gated by `viewRecycleBin` for Owners/Admins) lists soft-deleted issues with issue number, title, deletion timestamp, and deleter name, providing pagination, `Restore`, and confirmed `Delete permanently` actions with duplicate-submission protection.

## Test infrastructure

Integration tests use `MongoMemoryReplSet` from `mongodb-memory-server` (v12) via `server/tests/helpers/testDb.js`: a **one-node replica set with the WiredTiger storage engine** (MongoDB 8.0.4), not a standalone mongod. A static `os` runtime adapter keeps the MongoDB client-metadata handshake valid under Jest. Because it is a replica set, real multi-document transactions are supported: `tests/integration/transaction.test.js` verifies commit and rollback, and the Phase 3 suites exercise registration, organizations, discovery/join, membership, admin join requests, invitations, technicians, platform admins, audit and JWT/`/me` behavior against it. `npm run verify:transactions --workspace server` independently verifies that the configured `MONGODB_URI` supports commit and rollback.

## Planned — not implemented

Core Issue Management (creation, organization-scoped access, assignment, status transitions and the essential UI) is implemented in Phase 4 Batch 4.1; issue comments in Phase 5 Batch 5.1; the issue activity timeline in Phase 5 Batch 5.2; and issue soft deletion, the organization Recycle Bin, restore and permanent deletion in Phase 6. Still planned with no implemented endpoints, models or logic: upvotes, mandatory resolution notes, technician creation of issues and visibility of unassigned issues, WorkAssignment, notifications, attachments, analytics, and an email provider/outbox processor. OTP generation/verification, email verification during registration and forgot/reset-password flows are also planned. Their approved defaults are recorded in `docs/decisions.md` under **Planned decisions**.

**Phase 6 — soft deletion and Recycle Bin:** issues carry `deletedAt`/`deletedBy`; `deletedAt: null` means active. Soft-deleted issues are excluded from organization and technician issue lists/details and from comment/activity access (404), while the document, embedded status/assignment history and comments are preserved. The organization-scoped Recycle Bin (`GET /api/organizations/:organizationId/recycle-bin`, OWNER/ADMIN only, paginated, most-recently-deleted first) supports restore (`POST .../:issueId/restore`, clears the deletion markers) and permanent deletion (`DELETE .../:issueId`, removes the issue and its comments transactionally). Authorization is derived from the caller's ACTIVE membership; REPORTERs, technicians and Platform Super Admins without membership get 403. Issue numbers come from a monotonic per-organization counter (`Organization.issueCounter`) so they are never reused after permanent deletion.

# FixFlow Architecture

This is the long-term technical reference for FixFlow. It distinguishes two states:

- **Implemented** — supported by the current backend source and tests (Phase 3 Batches 1–10, Phase 4 Batch 4.1, Phase 5 Batches 5.1–5.2, and Phase 6), including mandatory Reporter organization selection, core Issue Management, secure issue comments, the issue activity timeline, and issue soft deletion with the organization Recycle Bin.
- **Planned** — future-phase work with no implemented endpoints, models or logic.

Source and tests are authoritative for implemented behavior. Detailed decisions are in `docs/decisions.md`; endpoint contracts are in `docs/api.md`.

## System shape

React SPA (Vercel) → Express REST API (Render) → MongoDB Atlas. Supabase Storage and an external email provider are planned integrations reached only from the backend. Authentication uses JWT access tokens held in memory plus hashed rotating refresh tokens in httpOnly cookies.

## Implemented principles

- Multi-tenancy is enforced server-side: identity from the JWT, the role from the caller's **active membership for the requested organization**, the organization ID from the route, and every query scoped by organization.
- Controllers are thin; services own business logic; validation uses Zod; errors are centralized.
- Every multi-document write runs in one MongoDB transaction via `withTransaction` (sequential session-bound writes).
- Audit records are append-only at the application level; organization and platform audit records are in separate collections.
- Mutations require an allowed Origin/Referer; CORS is exact-origin with credentials.

## Identity, roles and capabilities

- `OWNER`, `ADMIN` and `REPORTER` are the **only** Membership roles. `TECHNICIAN` is a **registration path** represented by `TechnicianProfile`, not an organization role. `SUPER_ADMIN` is represented separately by `PlatformAdmin`.
- The `User` model has **no** `organizationId` and no organization-role field; a user may hold several memberships with different roles in different organizations.
- JWT access tokens remain minimal: `sub`, `ver`, `jti` (plus standard `iat`/`exp`). No role, organization or platform claim is embedded.
- `GET /api/auth/me` derives capabilities from MongoDB at request time: active `PlatformAdmin` status, `TechnicianProfile` verification/availability, and the user's active memberships (`organizationId` + `role`).

## Phase 1 — Foundation (implemented)

Environment validation, database connection, structured logging, centralized errors, security headers, exact-origin CORS with credentials, Origin/Referer validation, rate limiting, `/health` and `/ready`, client scaffold, tests and CI skeleton.

## Phase 2 — Authentication (implemented)

JWT HS256 access tokens (15 min) are held in memory by the client. Refresh tokens are opaque, 48 random bytes, stored only as SHA-256 hashes, delivered in an httpOnly cookie scoped to `/api/auth`, and rotated with token families. Refresh rotation uses a lease, a preallocated successor ObjectId, a unique parent→successor index, and an AES-256-GCM encrypted delivery envelope created **before** the successor record so interrupted rotations can be recovered without storing plaintext tokens.

Envelope `purgeAt` (TTL) is independent of authentication decisions; expiry, revocation and reuse are evaluated from application timestamps. Envelopes carry `familyId` so family revocation can delete them reliably even when a rotation races. Missing encryption keys produce a retryable 503; authentication-tag failures are treated as security failures and revoke the family. Fingerprint mismatches inside the race window are soft signals only. Authentication uses separate configurable rate limiters for register, login, refresh, logout and failed logins; failed logins are keyed by a hashed normalized email. Reconciliation is idempotent, validates envelopes before finalizing, and reruns on MongoDB reconnection.

Registration does **not** log a user in; only successful `login`/`refresh` issue tokens. OTP, email verification and password reset remain planned.

## Phase 3 — Organization / RBAC foundation (implemented)

### Platform Super Admin

- Platform Super Admins live in a separate `PlatformAdmin` collection (one record per user, `ACTIVE` or `REVOKED`).
- They are provisioned only through a **protected server-side CLI**: `npm run bootstrap:super-admin --workspace server` (`server/scripts/bootstrapSuperAdmin.js`), targeting an already registered user via `--email=` (or `SUPER_ADMIN_EMAIL`). There is **no** public Super Admin registration, bootstrap or grant endpoint.
- Grant/revoke exist only as service functions; no HTTP route grants or revokes platform privileges. Every `/api/platform/**` route requires bearer authentication plus an `ACTIVE` `PlatformAdmin` record (`requirePlatformAdmin`).
- Platform actions are recorded in `PlatformAuditLog` (grant, revoke, technician verify/suspend/reverify, account suspension).

### Organization membership

- Canonical membership roles are exactly `OWNER`, `ADMIN`, `REPORTER`; the status values are `ACTIVE` and `REMOVED`. Removal is soft and a rejoin or invitation acceptance may reactivate a `REMOVED` membership.
- Unique indexes enforce one membership per user/organization and at most one active `OWNER` per organization.
- Role changes and removal are OWNER/ADMIN-only. Owners cannot be demoted or removed through ordinary endpoints, and the last active Owner cannot be removed. Admins may only assign `REPORTER` and cannot modify another Admin. Ownership transfer is Owner-only, serialized with a short-lived lock, and the previous Owner becomes Admin.

### Global technicians

- `TechnicianProfile` is a separate collection, one profile per user; a technician does **not** need an organization membership.
- Verification lifecycle: `PENDING_VERIFICATION` → `VERIFIED` or `SUSPENDED`; a `SUSPENDED` profile may request reverification back to `PENDING_VERIFICATION`. Availability is `AVAILABLE` or `UNAVAILABLE`.
- Only active Platform Super Admins can verify or suspend technicians, through `/api/platform` endpoints; those actions are written to `PlatformAuditLog`.
- The organization-facing directory (`GET /api/technicians`) lists only profiles that are `VERIFIED` **and** `AVAILABLE`. Issue-level technician visibility is a separate, planned decision.

### Registration

`POST /api/auth/register` is a discriminated union on `onboardingPath` with four paths (default `REPORTER` when omitted):

- **OWNER** — creates User, Organization and OWNER Membership transactionally; optionally returns a generated join code when the organization requires one.
- **ADMIN** — creates a pending `AdminJoinRequest` for the target organization; no membership until an Owner approves it.
- **REPORTER** — `organizationId` is mandatory; the organization must exist, be ACTIVE and permit joining under its `directJoiningEnabled` / `requireJoinCode` settings (a valid join code is required when configured). User and REPORTER Membership are created transactionally through the existing joining service; no organization-free Reporter account is created.
- **TECHNICIAN** — creates a pending `TechnicianProfile` (`PENDING_VERIFICATION`).

Registration returns `{ user, onboarding }` and never issues tokens or logs the user in.

### Organization discovery and joining

- Visibility is `PUBLIC` or `PRIVATE`. `GET /api/organizations/discover` returns only `ACTIVE` + `PUBLIC` organizations; **PRIVATE organizations are excluded from public discovery** and can be joined only by invitation or an explicitly shared valid join code.
- Joining settings are `directJoiningEnabled`, `requireJoinCode` and a hashed `joinCodeHash` (SHA-256 of the normalized code, `select: false`), plus `joinCodeRotatedAt`. `requireJoinCode` requires direct joining, and a PRIVATE organization cannot allow code-free direct joining.
- Direct joining creates a REPORTER membership and requires a valid join code when one is configured; PRIVATE direct joining always requires a code. Invalid, archived, joining-disabled or bad/missing-code cases fail safely with `JOIN_NOT_ALLOWED` / `JOIN_CODE_INVALID` / `ORGANIZATION_ARCHIVED`.
- Only an **Owner** can change joining settings or rotate the join code (`PATCH .../joining`, `POST .../join-code/rotate`). Join-code hashes never appear in API responses; the raw code is returned once at creation/rotation.

### Admin join requests

Statuses: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`. Requests are created during ADMIN registration or via `POST .../admin-requests`. Only an Owner may list, approve or reject them; the requester may cancel their own pending request, and self-approval/rejection is forbidden. Approval transactionally creates or upgrades the target to an ADMIN membership. All transitions write organization `AuditLog` records.

### Invitations

- Creation, listing and revocation are **Owner-only**. Only `ADMIN` and `REPORTER` are invitational roles; `OWNER` and `TECHNICIAN` cannot be invited.
- Only a `tokenHash` is stored; expiry is seven days. Accept/reject requires an authenticated user whose email matches the invitation, before a conditional claim that makes acceptance concurrency-safe. A `REMOVED` membership is reactivated rather than duplicated. Stale PENDING invitations are expired before duplicate checks, and `tokenHash` is never returned. The raw token is returned once only outside production; production email delivery is planned, not implemented.

### Audit

`AuditLog` (organization-scoped, mandatory `organizationId` and `actorId`) and `PlatformAuditLog` (platform-scoped, nullable actor) are separate collections with separate action/target enums. Both are application-level append-only: Mongoose hooks block updates/deletes, there is no `updatedAt`, and records are written only through the audit services.

### Indexes and readiness

Critical indexes are declared on the models and verified by `server/src/config/indexes.js`, which reads existing definitions first, refuses to drop or replace conflicting indexes, and throws visibly on a missing or misconfigured critical index. `GET /health` is process liveness; `GET /ready` returns 503 until MongoDB is connected **and** critical indexes are verified. Disconnect closes the gate immediately; reconnect requires fresh verification. A readiness middleware blocks all `/api` traffic with a safe `NOT_READY` response while closed.

### Request authorization flow

Organization-scoped requests run `authenticate → organizationContext → requireRoles`. `organizationContext` validates the organization ID, loads the organization, verifies the caller's active membership from MongoDB, derives the role solely from that membership, and rejects invalid IDs, missing organizations, archived organizations and missing memberships. `requireRoles` uses only the attached membership role and uppercase role constants; client-supplied IDs and roles are never accepted as authorization proof. Platform-scoped requests run `authenticate → requirePlatformAdmin`. Unauthenticated requests receive 401; authenticated callers lacking the required membership role or active PlatformAdmin status receive 403.

## Model inventory (verified against `server/src/models`)

All 13 models use Mongoose's default pluralized collection names (no explicit collection argument).

| Model                  | Responsibility                                          | Key relationships / details                                                                                                                                |
| ---------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`                 | Account identity, credentials, status and token version | No `organizationId`/role; `passwordHash` is `select: false`; many memberships and at most one PlatformAdmin                                                |
| `Membership`           | Org-scoped role assignment                              | `organizationId` → Organization, `userId` → User; role `OWNER`/`ADMIN`/`REPORTER`; status `ACTIVE`/`REMOVED`                                               |
| `Organization`         | Tenant record                                           | `createdBy` → User; `slug`, `type`, `visibility`, `joining` (hashed code), `status`; internal `issueCounter` and transfer-lock fields                      |
| `PlatformAdmin`        | Platform Super Admin grant                              | `userId` → User (unique); `ACTIVE`/`REVOKED`, `grantedBy`/`revokedBy`; source of platform authorization                                                    |
| `PlatformAuditLog`     | Platform-scoped append-only audit                       | Nullable `actorId`; `platform_admin.*`, `technician.*`, `account.suspended`; no `updatedAt`                                                                |
| `AuditLog`             | Organization-scoped append-only audit                   | `organizationId` + `actorId`; `organization.*`, `membership.*`, `ownership.transferred`, `invitation.*`, `admin_request.*`; no `updatedAt`                 |
| `Invitation`           | Email invitation to join an organization                | `organizationId`, `invitedBy`, `invitedEmail`, `intendedRole` `ADMIN`/`REPORTER`, `tokenHash`, 7-day `expiresAt`                                           |
| `AdminJoinRequest`     | ADMIN onboarding request awaiting Owner review          | `organizationId`, `userId`; `PENDING`/`APPROVED`/`REJECTED`/`CANCELLED`; review fields                                                                     |
| `TechnicianProfile`    | Global technician profile (no membership required)      | Unique `userId` → User; `verificationStatus`, `availability`, specializations, service areas, verifier fields                                              |
| `RefreshToken`         | Hashed opaque refresh token and family/rotation state   | `userId`, `tokenHash`, `familyId`, `parentId`, `replacedBy`, lease fields, `purgeAt` TTL                                                                   |
| `RefreshTokenDelivery` | AES-256-GCM envelope for crash-recoverable rotation     | `parentId`/`successorId` → RefreshToken, `familyId`, key/iv/authTag/ciphertext, `purgeAt` TTL                                                              |
| `Issue`                | Organization-scoped issue record                        | `organizationId` → Organization, `reporterId` → User, `assignedTechnicianId` → TechnicianProfile; unique org-scoped `issueNumber`, `deletedAt`/`deletedBy` |
| `IssueComment`         | Organization- and issue-scoped discussion message       | `organizationId` → Organization, `issueId` → Issue, `authorId` → User; display-only `authorRole`, `editedAt`; no attachments in Batch 5.1                  |

## Phase 4 — Core Issue Management (implemented)

### Issue model

`Issue` is organization-scoped: every document carries `organizationId`, `issueNumber`, `title`, `description`, `category`, `priority`, `status`, `reporterId`, `assignedTechnicianId` (a `TechnicianProfile` reference), optional `dueDate` and `location`, `resolvedAt`, `closedAt`, and internal `statusHistory` / `assignmentHistory` arrays that are the single source for the Batch 5.2 activity timeline. No organization role is duplicated on the issue.

Controlled enums: categories `ELECTRICAL`, `PLUMBING`, `NETWORK`, `MAINTENANCE`, `CLEANING`, `SECURITY`, `OTHER`; priorities `LOW`, `MEDIUM`, `HIGH`, `URGENT`; statuses `OPEN`, `ACKNOWLEDGED`, `IN_PROGRESS`, `ON_HOLD`, `RESOLVED`, `CLOSED`. `issueNumber` is unique per organization (`{ organizationId, issueNumber }` unique index); supporting indexes cover organization + status, reporter, assigned technician, category and priority. All list queries are paginated.

### Permissions

Derivation is entirely server-side from the active membership and assignment, never from client input:

- `OWNER` / `ADMIN` — view all organization issues, update details, change priority/category, assign/reassign technicians and perform valid status transitions.
- `REPORTER` — create issues and view only issues they reported; cannot update, assign or change status.
- `TECHNICIAN` — has no organization membership; accesses issue information only through issues assigned to their global profile via `/api/technician/issues`. An assigned technician sees only assigned issues, never unrelated organization issues.
- `SUPER_ADMIN` — gains no automatic access to organization issues; the normal membership rules still apply.

Issue routes reuse `authenticate → organizationContext → requireRoles`; technician routes use `authenticate → requireTechnicianProfile`.
