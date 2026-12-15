# FixFlow

**Collaborative Operations & Issue Resolution Platform**

FixFlow is a MERN-stack application designed to simplify issue reporting, assignment, collaboration and resolution for organizations such as colleges, residential communities and workplaces.

It provides a centralized platform where users can report operational issues, administrators can manage and assign them to technicians, and everyone with appropriate access can track progress and collaborate until resolution.

Instead of relying on scattered WhatsApp messages, phone calls or manual follow-ups, FixFlow provides a structured and transparent issue-resolution workflow.

---

## Key Features

### Authentication & Organization Management

- User authentication with access and refresh token handling.
- Organization creation and management.
- Organization memberships with role-based access.
- Organization invitations and Admin join requests.
- Support for users belonging to multiple organizations.
- Platform-level Super Admin management.

### Issue Management

- Create and manage organization issues.
- Organization-specific issue numbering.
- Issue categories, priorities and statuses.
- Assign issues to technicians.
- Search, filtering and pagination.
- Technician-specific assigned issue views.
- Status transitions and resolution tracking.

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

- Phase 6 is currently under development.
- Final functionality and availability will be documented after implementation and testing.

---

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

---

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
        SERVICES["Business Logic / Services"]
        CONTROLLERS["Controllers"]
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
3. Express routes receive and validate requests.
4. Authentication middleware verifies the user's identity.
5. Authorization middleware checks organization membership and permissions.
6. Controllers and services execute business logic.
7. Mongoose communicates with MongoDB.
8. The API returns a structured response to the frontend.

**Security principle:** Authorization is enforced on the backend. Frontend role checks are used for presentation and navigation, not as the source of truth for access control.

---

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
- A user's role is determined by their membership in the active organization.
- Technicians have separate technician profiles rather than ordinary organization memberships.
- Technicians can access only issues assigned to them.
- Platform Super Admin privileges do not automatically grant access to private organization issues.
- Organization data is isolated using server-side organization scoping.

---

## Issue Resolution Workflow

```mermaid
flowchart TD
    A["Reporter creates an issue"]
    B["Issue is stored in MongoDB"]
    C["Owner / Admin reviews the issue"]
    D["Technician is assigned"]
    E["Technician works on the issue"]
    F["Technician marks issue as resolved"]
    G["Issue history and activity are retained"]

    A --> B --> C --> D --> E --> F --> G
```

The application also supports issue-level comments and activity history, allowing authorized users to collaborate and follow changes throughout the resolution process.

---

## Database Architecture

The following diagram represents the major application entities and their conceptual relationships.

```mermaid
erDiagram
    USER ||--o{ MEMBERSHIP : has
    ORGANIZATION ||--o{ MEMBERSHIP : contains
    USER ||--o| TECHNICIAN_PROFILE : may_have
    ORGANIZATION ||--o{ ISSUE : owns
    USER ||--o{ ISSUE : reports
    TECHNICIAN_PROFILE o|--o{ ISSUE : assigned_to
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
    }

    ISSUE_COMMENT {
        ObjectId _id
        ObjectId organizationId
        ObjectId issueId
        ObjectId authorId
        string content
    }
```

Issue status and assignment history are embedded in the Issue document and used to construct the activity timeline.

The actual implementation may contain additional supporting collections and fields.

---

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

---

## API Overview

The backend exposes REST APIs under the existing Express route structure.

The following are representative implemented endpoints.

| Method | Endpoint                                                        | Purpose                         |
| ------ | --------------------------------------------------------------- | ------------------------------- |
| GET    | `/health`                                                       | Process liveness                |
| GET    | `/ready`                                                        | Database and index readiness    |
| POST   | `/api/organizations/:organizationId/issues`                     | Create an issue                 |
| GET    | `/api/organizations/:organizationId/issues`                     | List organization issues        |
| GET    | `/api/organizations/:organizationId/issues/:issueId`            | Get issue details               |
| PATCH  | `/api/organizations/:organizationId/issues/:issueId`            | Update issue details            |
| POST   | `/api/organizations/:organizationId/issues/:issueId/assign`     | Assign a technician             |
| PATCH  | `/api/organizations/:organizationId/issues/:issueId/status`     | Update issue status             |
| GET    | `/api/organizations/:organizationId/issues/:issueId/comments`   | List issue comments             |
| POST   | `/api/organizations/:organizationId/issues/:issueId/comments`   | Add a comment                   |
| GET    | `/api/organizations/:organizationId/issues/:issueId/activities` | Retrieve issue activity history |
| GET    | `/api/technician/issues`                                        | List assigned technician issues |
| GET    | `/api/technician/issues/:issueId`                               | Retrieve an assigned issue      |

Additional authentication, organization, membership, invitation, technician and administration endpoints are documented in [`docs/api.md`](docs/api.md).

---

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

Refresh tokens are not stored in browser storage. The access token is held in memory.

### Client Environment

Create `client/.env`:

```env
VITE_API_URL=http://localhost:4000
```

`VITE_API_URL` is optional and defaults to `http://localhost:4000`.

---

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

---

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

---

## Health & Readiness

The API provides two health endpoints:

- `GET /health` – Confirms that the API process is alive.
- `GET /ready` – Returns HTTP 200 only when MongoDB is connected and critical indexes are verified; otherwise returns HTTP 503.

Neither endpoint exposes sensitive infrastructure details.

---

## Testing & Verification

Run the complete verification commands from the repository root:

```bash
npm test
npm run lint
npm run format:check
npm run build
npm run verify:transactions --workspace server
```

The test suites cover backend API behavior, authorization, organization isolation, validation, issue management, collaboration and frontend workflows.

Refer to the latest test execution results before reporting final test counts.

---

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
7. Configure production cookie settings, proxy trust and CORS.
8. Bootstrap the first Platform Super Admin through the protected CLI.
9. Verify `/health` and `/ready` on the deployed backend.
10. Test authentication, issue creation, assignment, comments and activity workflows on the deployed application.

### Live Application

- **Frontend:** To be added after deployment.
- **Backend API:** To be added after deployment.
- **GitHub Repository:** To be added.

---

## Screenshots

Application screenshots will be added here after final UI verification.

Suggested screenshots:

1. Landing page and authentication.
2. Organization dashboard.
3. Issue listing and filtering.
4. Issue details and assignment.
5. Issue comments and activity timeline.
6. Technician dashboard.
7. Platform administration.

---

## AI-Assisted Development Experience

AI development tools were used as development assistance during the project. All generated or suggested code must be reviewed, tested and understood before integration.

### Code0 Development Activities

The assessment requires documenting 3–5 genuine Code0-assisted activities.

| Activity            | Code0 assistance                      | Independent verification | Outcome       |
| ------------------- | ------------------------------------- | ------------------------ | ------------- |
| 1. To be documented | To be filled after actual Code0 usage | Tests and code review    | To be updated |
| 2. To be documented | To be filled after actual Code0 usage | Tests and code review    | To be updated |
| 3. To be documented | To be filled after actual Code0 usage | Tests and code review    | To be updated |

Only activities actually performed using Code0 should be included in the final submission.

---

## Engineering Decisions

Some key architectural decisions:

- Organization membership determines organization-specific permissions.
- Users can have different roles in different organizations.
- Technician profiles are separate from organization memberships.
- Authorization is enforced server-side.
- Organization data is scoped by `organizationId`.
- Refresh tokens are handled through secure cookies rather than browser storage.
- Issue status and assignment histories are embedded in issue documents.
- Comments and activity records are scoped to their associated organization and issue.

For additional details, see:

- [Architecture](docs/architecture.md)
- [Architecture Decisions](docs/decisions.md)
- [API Documentation](docs/api.md)

---

## Future Enhancements

Potential future improvements include:

- In-app notifications.
- Email notifications.
- Issue attachment and photo uploads.
- Operational analytics and reporting.
- Additional workflow automation.

These are future enhancements and should not be interpreted as currently implemented features.

---

## License

Add the appropriate license information before making the repository public.
