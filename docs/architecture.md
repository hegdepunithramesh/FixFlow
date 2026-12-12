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

Detailed decisions and defaults are in `docs/decisions.md`.
