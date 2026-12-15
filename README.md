# FixFlow

**Collaborative Operations & Issue Resolution Platform**

FixFlow is a MERN-stack application designed to simplify issue reporting, assignment, collaboration, and resolution for organizations such as colleges, residential communities, and workplaces.

It provides a centralized platform where users can report operational issues, administrators can manage and assign them to technicians, and authorized users can track progress and collaborate until resolution.

Instead of relying on scattered WhatsApp messages, phone calls, or manual follow-ups, FixFlow provides a structured and transparent issue-resolution workflow.

## Key Features

### Authentication & Organization Management

- User authentication with access and refresh token handling.
- Organization creation and management.
- Organization memberships with role-based access control.
- Organization invitations and Admin join requests.
- Support for users belonging to multiple organizations.
- Organization discovery and joining workflows.
- Separate Platform Super Admin management.

### Issue Management

- Create and manage organization issues.
- Organization-specific issue numbering.
- Issue categories, priorities, and statuses.
- Assign issues to technicians.
- Search, filtering, and pagination.
- Technician-specific assigned issue views.
- Status transitions and resolution tracking.
- Embedded status and assignment history.

### Collaboration

- Issue-level comments and discussions.
- Edit and delete permissions for comments.
- Activity timeline showing issue status and assignment changes.
- Historical tracking of issue updates.
- Organization-scoped access to issue discussions and history.

### Technician Management

- Dedicated technician profiles.
- Technician verification and suspension lifecycle.
- Technician availability management.
- Assignment-based access to technician issues.
- Verified and available technicians can be listed for assignment.

### Platform Administration

- Separate Platform Super Admin capabilities.
- Protected CLI-based Super Admin bootstrap.
- Platform-level technician verification and suspension.
- Organization-level permissions remain separate from platform administration.

### Recycle Bin & Issue Recovery

- Soft deletion of issues instead of immediate removal.
- Organization-scoped Recycle Bin for Owners and Admins.
- Restore previously deleted issues.
- Permanently delete issues when required.
- Transactional removal of associated comments during permanent deletion.
- Deleted issues are excluded from normal issue operations.
- Monotonic organization-specific issue numbering prevents reuse of deleted issue numbers.

## Technology Stack

| Layer            | Technologies                  |
| ---------------- | ----------------------------- |
| Frontend         | React, JavaScript, Vite       |
| Styling          | Tailwind CSS                  |
| Routing          | React Router                  |
| State Management | Context API                   |
| HTTP Client      | Axios                         |
| Backend          | Node.js, Express.js           |
| Database         | MongoDB, Mongoose             |
| Authentication   | JWT, refresh-token cookies    |
| Validation       | Zod                           |
| Backend Testing  | Jest, Supertest               |
| Frontend Testing | Vitest, React Testing Library |
| Code Quality     | ESLint, Prettier              |
| Deployment       | MongoDB Atlas, Render, Vercel |
| Version Control  | Git, GitHub                   |

The application is organized as an npm workspace monorepo containing separate client and server applications.

## System Architecture

The following diagram illustrates the high-level application architecture.

```mermaid
flowchart TB
    U["Users"]

    subgraph CLIENT["React Frontend"]
        UI["React UI Components"]
        ROUTER["React Router"]
        STATE["Context API"]
        API["Axios API Client"]
    end

    subgraph SERVER["Express Backend"]
        ROUTES["API Routes"]
        AUTH["Authentication Middleware"]
        RBAC["Role & Organization Authorization"]
        VALIDATION["Zod Validation"]
        CONTROLLERS["Controllers"]
        SERVICES["Business Logic / Services"]
    end

    subgraph DATABASE["MongoDB"]
        USERS["Users"]
        ORGS["Organizations"]
        MEMBERS["Memberships"]
        TECHS["Technician Profiles"]
        ISSUES["Issues"]
        COMMENTS["Issue Comments"]
    end

    U --> UI
    UI --> ROUTER
    ROUTER --> STATE
    STATE --> API
    API --> ROUTES
    ROUTES --> AUTH
    AUTH --> RBAC
    RBAC --> VALIDATION
    VALIDATION --> CONTROLLERS
    CONTROLLERS --> SERVICES
    SERVICES --> DATABASE
```

### Request Flow

1. A user interacts with the React application.
2. The frontend sends API requests through Axios.
3. Express routes receive incoming requests.
4. Authentication middleware verifies the user's identity.
5. Authorization checks organization membership and permissions.
6. Zod validates request data.
7. Controllers and services execute business logic.
8. Mongoose communicates with MongoDB.
9. The API returns a structured response to the frontend.

**Security principle:** Authorization is enforced on the backend. Frontend role checks are used for presentation and navigation, not as the source of truth for access control.

## Role-Based Access Control

FixFlow uses organization-scoped permissions rather than storing a single global organization role on the user.

| Role        | Scope           | Responsibilities                                    |
| ----------- | --------------- | --------------------------------------------------- |
| SUPER_ADMIN | Platform        | Platform administration and technician verification |
| OWNER       | Organization    | Organization management and issue administration    |
| ADMIN       | Organization    | Manage and assign organization issues               |
| REPORTER    | Organization    | Create issues and access their own reported issues  |
| TECHNICIAN  | Assigned issues | View and update issues assigned to them             |

### Authorization Design

- A user can belong to multiple organizations.
- A user's organization role is determined by their membership in the active organization.
- Technicians have separate technician profiles rather than ordinary organization memberships.
- Technicians can access only issues assigned to them.
- Platform Super Admin privileges do not automatically grant access to private organization issues.
- Organization data is isolated using server-side organization scoping.
- Recycle Bin operations are restricted to authorized organization Owners and Admins.

## Issue Resolution Workflow

```mermaid
flowchart TD
    A["Reporter creates an issue"]
    B["Issue is stored in MongoDB"]
    C["Owner / Admin reviews the issue"]
    D["Technician is assigned"]
    E["Technician works on the issue"]
    F["Technician marks issue as resolved"]
    G["Authorized users collaborate and review activity"]
    H["Issue can be soft-deleted when required"]
    I["Owner / Admin restores or permanently deletes it"]

    A --> B --> C --> D --> E --> F --> G --> H --> I
```

The application supports issue-level comments and activity history, allowing authorized users to collaborate and follow changes throughout the resolution process.

### Issue Lifecycle

Supported issue statuses:

- `OPEN`
- `ACKNOWLEDGED`
- `IN_PROGRESS`
- `ON_HOLD`
- `RESOLVED`
- `CLOSED`

Supported categories:

- `ELECTRICAL`
- `PLUMBING`
- `NETWORK`
- `MAINTENANCE`
- `CLEANING`
- `SECURITY`
- `OTHER`

Supported priorities:

- `LOW`
- `MEDIUM`
- `HIGH`
- `URGENT`

### Issue Deletion Lifecycle

FixFlow uses soft deletion to preserve recoverability.

1. An authorized Owner or Admin deletes an issue.
2. The issue receives `deletedAt` and `deletedBy` fields.
3. Deleted issues are excluded from normal issue lists and operations.
4. Authorized Owners and Admins can view deleted issues in the organization's Recycle Bin.
5. An issue can be restored or permanently deleted.
6. Permanent deletion removes the issue and its associated comments transactionally.

Issue numbers are maintained using a monotonic per-organization counter. Permanently deleted issue numbers are not reused.

## Database Architecture

The following diagram represents the major application entities and their conceptual relationships. It is a simplified overview rather than a complete schema.

```mermaid
erDiagram
    USER ||--o{ MEMBERSHIP : has
    ORGANIZATION ||--o{ MEMBERSHIP : contains
    USER ||--o| TECHNICIAN_PROFILE : may_have
    ORGANIZATION ||--o{ ISSUE : owns
    USER ||--o{ ISSUE : reports
    ISSUE ||--o{ ISSUE_COMMENT : has
    USER ||--o{ ISSUE_COMMENT : authors

    USER {
        ObjectId _id
        string name
        string email
    }

    ORGANIZATION {
        ObjectId _id
        string name
        number issueCounter
    }

    MEMBERSHIP {
        ObjectId _id
        ObjectId userId
        ObjectId organizationId
        string role
    }

    TECHNICIAN_PROFILE {
        ObjectId _id
        ObjectId userId
        string verificationStatus
        string availability
    }

    ISSUE {
        ObjectId _id
        ObjectId organizationId
        string issueNumber
        string title
        string category
        string priority
        string status
        ObjectId reporterId
        ObjectId assignedTechnicianId
        date deletedAt
        ObjectId deletedBy
    }

    ISSUE_COMMENT {
        ObjectId _id
        ObjectId organizationId
        ObjectId issueId
        ObjectId authorId
        string content
    }
```

Issue status and assignment histories are embedded in the Issue document and used to construct the activity timeline.

The actual implementation contains additional supporting models, fields, and indexes. Refer to `docs/architecture.md` for further architectural details.

## Project Structure

The repository is an npm workspace monorepo.

```text
FixFlow/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── ...
│   ├── package.json
│   └── ...
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── validations/
│   │   └── ...
│   ├── tests/
│   ├── package.json
│   └── ...
│
├── docs/
│   ├── architecture.md
│   ├── decisions.md
│   └── api.md
│
├── package.json
└── README.md
```

## API Overview

The backend exposes REST APIs under the `/api` route structure.

The following are representative implemented endpoints.

| Method | Endpoint                                                          | Purpose                          |
| ------ | ----------------------------------------------------------------- | -------------------------------- |
| GET    | `/health`                                                         | Process liveness                 |
| GET    | `/ready`                                                          | Database and index readiness     |
| POST   | `/api/organizations/:organizationId/issues`                       | Create an issue                  |
| GET    | `/api/organizations/:organizationId/issues`                       | List organization issues         |
| GET    | `/api/organizations/:organizationId/issues/:issueId`              | Get issue details                |
| PATCH  | `/api/organizations/:organizationId/issues/:issueId`              | Update issue details             |
| POST   | `/api/organizations/:organizationId/issues/:issueId/assign`       | Assign a technician              |
| PATCH  | `/api/organizations/:organizationId/issues/:issueId/status`       | Update issue status              |
| GET    | `/api/organizations/:organizationId/issues/:issueId/comments`     | List issue comments              |
| POST   | `/api/organizations/:organizationId/issues/:issueId/comments`     | Add a comment                    |
| GET    | `/api/organizations/:organizationId/issues/:issueId/activities`   | Retrieve issue activity history  |
| GET    | `/api/organizations/:organizationId/recycle-bin`                  | List deleted organization issues |
| POST   | `/api/organizations/:organizationId/recycle-bin/:issueId/restore` | Restore a deleted issue          |
| DELETE | `/api/organizations/:organizationId/recycle-bin/:issueId`         | Permanently delete an issue      |
| GET    | `/api/technician/issues`                                          | List assigned technician issues  |
| GET    | `/api/technician/issues/:issueId`                                 | Retrieve an assigned issue       |

Technician-specific comment and activity endpoints are also implemented.

Additional authentication, organization, membership, invitation, technician, and administration endpoints are documented in [`docs/api.md`](docs/api.md).

### API Response Convention

Successful responses use a consistent envelope:

```json
{
  "success": true,
  "data": {}
}
```

Error responses use:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Description of the error"
  }
}
```

Logout endpoints that return HTTP `204` do not include a response body.

## Security Design

Some important security decisions include:

- Short-lived JWT access tokens signed using HS256.
- Access tokens held in frontend memory rather than browser storage.
- Opaque refresh tokens stored in HTTP-only cookies.
- Refresh-token rotation.
- Refresh-token fingerprint hashing and encryption.
- Server-side role and organization authorization.
- Request validation using Zod.
- Organization-scoped data access.
- Rate limiting and protected administrative operations.
- API readiness gating and mutation Origin/Referer allow-list checks.

The refresh cookie is scoped to `/api/auth` and uses the `fixflow_refresh` name.

The first Platform Super Admin is bootstrapped through a protected CLI command rather than public registration.

See [`docs/architecture.md`](docs/architecture.md) and [`docs/decisions.md`](docs/decisions.md) for implementation details.

## Requirements

- Node.js 22 LTS or newer.
- npm 10 or newer.
- MongoDB.
- MongoDB Atlas replica set recommended for production.

Tests use a one-node WiredTiger `MongoMemoryReplSet`.

## Installation & Setup

Clone the repository:

```bash
git clone <YOUR_PUBLIC_GITHUB_REPOSITORY_URL>
cd FixFlow
```

Install dependencies:

```bash
npm install
```

Create the environment files manually:

- `server/.env`
- `client/.env`

Do not commit environment files or expose credentials.

### Server Environment

Create `server/.env`:

| Variable                                   | Required | Purpose                                             |
| ------------------------------------------ | -------- | --------------------------------------------------- |
| `MONGODB_URI`                              | Yes      | MongoDB connection string                           |
| `CLIENT_ORIGINS`                           | Yes      | Comma-separated exact frontend origins              |
| `JWT_ACCESS_SECRET`                        | Yes      | At least 32 characters; access-token signing        |
| `FINGERPRINT_HASH_SECRET`                  | Yes      | At least 32 characters; refresh fingerprint hashing |
| `REFRESH_TOKEN_ENCRYPTION_KEY`             | Yes      | Base64 encoding of exactly 32 bytes                 |
| `REFRESH_TOKEN_ENCRYPTION_KEY_ID`          | Yes      | Active encryption key identifier                    |
| `REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY`    | No       | Previous key for rotation                           |
| `REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID` | No       | Previous key identifier                             |
| `COOKIE_DOMAIN`                            | No       | Optional production cookie domain                   |
| `COOKIE_SAME_SITE`                         | No       | `lax` or `none`                                     |
| `TRUST_PROXY`                              | No       | Express trust-proxy hop count                       |
| `LOG_LEVEL`                                | No       | Logging configuration                               |
| `PORT`                                     | No       | API port                                            |
| `RATE_LIMIT_*`                             | No       | Rate-limit configuration                            |
| `*_RATE_LIMIT_MAX`                         | No       | Individual rate-limit maximums                      |
| `SUPER_ADMIN_EMAIL`                        | No       | Email used by the Super Admin bootstrap CLI         |

`NODE_ENV=production` enables secure refresh cookies.

Use strong, unique secrets and keep production credentials outside source control.

### Client Environment

Create `client/.env`:

```env
VITE_API_URL=http://localhost:4000
```

`VITE_API_URL` is optional and defaults to `http://localhost:4000`.

## Running the Application

Start the backend in one terminal:

```bash
npm run dev:server
```

Start the frontend in another terminal:

```bash
npm run dev:client
```

The Vite development server will display the local frontend URL in its terminal output.

The API uses the configured `PORT` and defaults to port `4000`.

## Available Scripts

| Command                                                                 | Purpose                                               |
| ----------------------------------------------------------------------- | ----------------------------------------------------- |
| `npm run dev:server`                                                    | Start API in watch mode                               |
| `npm run dev:client`                                                    | Start Vite frontend                                   |
| `npm run lint`                                                          | Run ESLint across both workspaces                     |
| `npm run format:check`                                                  | Check Prettier formatting                             |
| `npm run format`                                                        | Format project files                                  |
| `npm test`                                                              | Run server Jest and client Vitest suites              |
| `npm run build`                                                         | Build both workspaces                                 |
| `npm run bootstrap:super-admin --workspace server -- --email=<address>` | Grant Platform Super Admin to an existing active user |
| `npm run verify:transactions --workspace server`                        | Verify transaction commit and rollback                |
| `npm run audit:legacy-data --workspace server`                          | Generate a read-only legacy technician data report    |

## Health & Readiness

The API provides two health endpoints:

- `GET /health` – Confirms that the API process is alive.
- `GET /ready` – Returns HTTP `200` only when MongoDB is connected and critical indexes are verified; otherwise returns HTTP `503`.

Neither endpoint exposes sensitive infrastructure details.

## Testing & Verification

Run the complete verification commands from the repository root:

```bash
npm test
npm run lint
npm run format:check
npm run build
npm run verify:transactions --workspace server
```

The test suites cover backend API behavior, authorization, organization isolation, validation, issue management, collaboration, Recycle Bin operations, and frontend workflows.

The transaction verification command checks transaction commit and rollback behavior.

Refer to the latest test execution results before reporting final test counts.

## Frontend Design

The frontend follows a light-first enterprise SaaS design direction, emphasizing usability, consistency, and clear information hierarchy.

Design characteristics include:

- Compact application navigation and responsive layouts.
- Reusable UI components and consistent form patterns.
- Clear issue status and priority indicators.
- Responsive desktop, tablet, and mobile layouts.
- Dedicated views for Owners, Admins, Reporters, Technicians, and Platform Super Admins.
- Public landing page introducing the product and its workflows.

The interface uses a restrained palette of white, cool grey, muted cobalt, charcoal, and orange accents. Green, amber, and red are reserved for status and validation indicators.

## Deployment

The application is designed for deployment using:

- **MongoDB Atlas** – Database.
- **Render** – Express backend.
- **Vercel** – React frontend.

### Deployment Checklist

1. Configure a MongoDB Atlas replica set and set `MONGODB_URI`.
2. Deploy the backend using:

   ```bash
   npm run start --workspace server
   ```

3. Configure all required backend environment variables.
4. Set `CLIENT_ORIGINS` to the exact deployed frontend origin.
5. Build the frontend using:

   ```bash
   npm run build --workspace client
   ```

6. Set `VITE_API_URL` to the deployed backend URL.
7. Configure production cookie settings, proxy trust, and CORS.
8. Bootstrap the first Platform Super Admin through the protected CLI.
9. Verify `/health` and `/ready` on the deployed backend.
10. Test authentication, organization access, issue creation, assignment, comments, activity history, and Recycle Bin workflows on the deployed application.

### Live Application

- **Frontend:** To be added after deployment.
- **Backend API:** To be added after deployment.
- **GitHub Repository:** To be added.

## AI-Assisted Development Experience

AI-assisted development tools were used selectively throughout FixFlow to support development, code understanding, and problem-solving.

The focus was on using AI as a development aid rather than relying on generated output without verification. Suggested implementations were reviewed against the existing architecture, modified where necessary, and validated through code inspection, testing, and manual verification.

### Code0 Usage

Code0 was used during selected parts of the development process.

The assessment-specific Code0 activity record will document:

- The development task for which Code0 was used.
- The assistance provided by Code0.
- Changes or decisions independently made after reviewing its suggestions.
- The verification performed to establish correctness.
- The resulting contribution to the application.

Only genuine Code0-assisted activities are included in this record. Work performed using other development tools is not attributed to Code0.

### Independent Verification

Development work was validated through:

- Backend API and authorization tests.
- Frontend component and workflow tests.
- Organization-level access-control checks.
- Transaction commit and rollback verification.
- ESLint and Prettier checks.
- Production build verification.
- Manual testing of major user workflows.

The objective was to ensure that AI-assisted suggestions were understood, reviewed, and validated before being integrated.

## Engineering Decisions

Some key architectural decisions include:

- Organization membership determines organization-specific permissions.
- Users can have different roles in different organizations.
- Technician profiles are separate from organization memberships.
- Authorization is enforced server-side.
- Organization data is scoped by `organizationId`.
- Refresh tokens are handled through secure cookies rather than browser storage.
- Issue status and assignment histories are embedded in issue documents.
- Comments and activity records are scoped to their associated organization and issue.
- Soft deletion allows issues to be recovered.
- Permanent deletion removes the issue and associated comments transactionally.
- Monotonic organization-specific issue numbering prevents deleted issue numbers from being reused.

For additional details, see:

- [Architecture](docs/architecture.md)
- [Architecture Decisions](docs/decisions.md)
- [API Documentation](docs/api.md)

## Future Enhancements

The following capabilities are planned and are not currently implemented:

- In-app notifications.
- Email notifications and email-provider integration.
- Issue attachment and photo uploads.
- Operational analytics and reporting.
- OTP and email verification.
- Forgot-password and password-reset workflows.
- Additional workflow automation.

These items should not be interpreted as currently available application features.

## License

Add the appropriate license information before making the repository public.
