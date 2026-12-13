# FixFlow Architecture (approved v3 summary)

## System shape

React SPA (Vercel) → Express REST API (Render) → MongoDB Atlas. Supabase Storage and an external email provider are reached only from the backend. Authentication uses JWT access tokens held in memory plus hashed rotating refresh tokens in httpOnly cookies.

## Non-negotiable principles

- Multi-tenancy is enforced server-side: identity from JWT, role from `memberships`, `organizationId` from the route, every query scoped by organization.
- Controllers are thin; services own business logic; validation is Zod; errors are centralized.
- Issues use optimistic concurrency with a `version` field and atomic conditional updates; stale writes return `409`.
- Deletion is soft by default; permanent deletion is Owner/Admin only and cleans related records and files.
- The email provider delivers messages only; FixFlow owns notification logic and templates.
- OTP/email verification and password-reset are deferred stretch work, not part of the core.

## Phase 1

Foundation only: env validation, database connection, structured logging, centralized errors, security headers, exact-origin CORS with credentials, Origin/Referer validation, rate limiting, `/health` and `/ready`, client scaffold, tests and CI skeleton.

## Phase 2 — Authentication

JWT HS256 access tokens (15 min) are held in memory by the client. Refresh tokens are opaque, 48 random bytes, stored only as SHA-256 hashes, delivered in an httpOnly cookie scoped to `/api/auth`, and rotated with token families. Refresh rotation uses a lease, a preallocated successor ObjectId, a unique parent→successor index, and an AES-256-GCM encrypted delivery envelope created **before** the successor record so interrupted rotations can be recovered without storing plaintext tokens.

Envelope `purgeAt` (TTL) is independent of authentication decisions; expiry, revocation and reuse are evaluated from application timestamps. Envelopes carry `familyId` so family revocation can delete them reliably even when a rotation races. Missing encryption keys produce a retryable 503; authentication-tag failures are treated as security failures and revoke the family. Fingerprint mismatches inside the race window are soft signals only. Authentication uses separate configurable rate limiters for register, login, refresh, logout and failed logins; failed logins are keyed by a hashed normalized email. Reconciliation is idempotent, validates envelopes before finalizing, and reruns on MongoDB reconnection.

OTP, email verification and password reset remain deferred.

Detailed decisions and defaults are in `docs/decisions.md`.
