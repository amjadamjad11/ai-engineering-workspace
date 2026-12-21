# @ai-workspace/api â€” Backend Application

**Domain:** Core Backend Modular Monolith  
**Framework:** NestJS 10.x  
**ORM:** Prisma 6.x  
**Database:** PostgreSQL 16+ (Supabase)  
**Language:** TypeScript  
**Owner:** Backend Lead (Amjad)  
**Package Namespace:** `@ai-workspace/api`  

---

## 1. Overview

This directory contains the core backend API for the AI Engineering Workspace platform. It provides REST APIs, WebSocket real-time collaboration channels, AI provider integrations, permission-aware RAG vector search, and Model Context Protocol (MCP) server endpoints.

---

## 2. Directory Structure

```
apps/api/
â”œâ”€â”€ prisma/
â”‚   â”œâ”€â”€ schema.prisma                             # Definitive Prisma 6 relational schema
â”‚   â””â”€â”€ custom-migration-sql.md                   # Raw SQL triggers & constraints appended to initial migration
â”œâ”€â”€ src/
â”‚   â”œâ”€â”€ common/
â”‚   â”‚   â”œâ”€â”€ filters/
â”‚   â”‚   â”‚   â””â”€â”€ http-exception.filter.ts         # Global exception filter (ApiErrorResponse envelope)
â”‚   â”‚   â””â”€â”€ interceptors/
â”‚   â”‚       â””â”€â”€ transform-response.interceptor.ts # Global response transformer (ApiResponse envelope)
â”‚   â”œâ”€â”€ config/
â”‚   â”‚   â”œâ”€â”€ env.config.ts                         # Zod-validated environment schema
â”‚   â”‚   â””â”€â”€ swagger.config.ts                     # OpenAPI / Swagger configuration
â”‚   â”œâ”€â”€ database/
â”‚   â”‚   â”œâ”€â”€ prisma.service.ts                     # PrismaClient wrapper with NestJS lifecycle hooks
â”‚   â”‚   â””â”€â”€ prisma.module.ts                      # Global NestJS module exporting PrismaService
â”‚   â”œâ”€â”€ dto/
â”‚   â”‚   â””â”€â”€ ping.dto.ts                           # Sample validated DTO
â”‚   â”œâ”€â”€ app.controller.ts                         # Root controller (/api/v1/health & /ping)
â”‚   â”œâ”€â”€ app.module.ts                             # Root NestJS application module
â”‚   â”œâ”€â”€ app.service.ts                            # Service providing health status & ping echo
â”‚   â””â”€â”€ main.ts                                   # Application bootstrap & global pipeline setup
â”œâ”€â”€ .env.example                                  # Documented environment variables template
â”œâ”€â”€ nest-cli.json                                 # NestJS CLI build and schematic configuration
â”œâ”€â”€ package.json                                  # Backend scripts & dependencies
â”œâ”€â”€ tsconfig.json                                 # TypeScript compiler configuration (decorators enabled)
â”œâ”€â”€ tsconfig.build.json                           # Production build TypeScript configuration
â””â”€â”€ README.md
```

---

## 3. Available Scripts

Run these scripts from the **repository root**:

```bash
# Build the backend application
npm run build --workspace=@ai-workspace/api

# Start in development mode with hot reload
npm run start:dev --workspace=@ai-workspace/api

# Start in production mode
npm run start:prod --workspace=@ai-workspace/api

# Validate Prisma schema syntax and relational constraints
npm run prisma:validate --workspace=@ai-workspace/api

# Generate strongly typed Prisma Client
npm run prisma:generate --workspace=@ai-workspace/api
```

---

## 4. Environment Variables

Copy `.env.example` to `.env`:
```bash
cp apps/api/.env.example apps/api/.env
```

| Variable | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | `development \| production \| test` | No (default: `development`) | Runtime environment |
| `PORT` | `number` | No (default: `4000`) | HTTP listening port |
| `API_PREFIX` | `string` | No (default: `api/v1`) | Global API route prefix |
| `CORS_ORIGIN` | `string` | No (default: `*`) | Allowed CORS origins |
| `DATABASE_URL` | `string (URL)` | **Yes** (for DB features) | Supabase connection pooler URL (e.g. `aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true`) for application runtime queries |
| `DIRECT_URL` | `string (URL)` | **Yes** (for migrations) | Migration connection URL: either direct PostgreSQL connection (`db.[project-ref].supabase.co:5432`) or Supabase Session Pooler (`aws-0-[region].pooler.supabase.com:5432`) used by Prisma CLI |
| `SUPABASE_URL` | `string (URL)` | No | Supabase project REST API URL |
| `SUPABASE_ANON_KEY` | `string` | No | Supabase anonymous public key |
| `SUPABASE_SERVICE_ROLE_KEY` | `string` | No | Supabase service-role key (server-side only â€” never expose to client) |
| `SUPABASE_JWT_SECRET` | `string` | No | Secret used to verify Supabase JWT tokens |
| `OPENAI_API_KEY` | `string` | No | OpenAI API key (AI features only) |
| `ANTHROPIC_API_KEY` | `string` | No | Anthropic Claude API key (AI features only) |
| `OLLAMA_BASE_URL` | `string (URL)` | No | Ollama local inference server URL (AI features only) |

> **Note on Connection Types and Hostnames:**
> It is important to distinguish direct PostgreSQL connections from Supabase Pooler connections based on their hostname and port:
> - **Direct PostgreSQL (`db.[project-ref].supabase.co:5432`):** Direct database server. Resolves via IPv6. Supports standard DDL and full session features.
> - **Session Pooler (`aws-0-[region].pooler.supabase.com:5432`):** Supavisor session-mode pooler. Provides IPv4 compatibility for environments where IPv6 is not routed, but client sessions lack dynamic database creation privileges.
> - **Transaction Pooler (`aws-0-[region].pooler.supabase.com:6543?pgbouncer=true`):** Supavisor transaction-mode pooler. Designed exclusively for high-concurrency application queries (`SELECT`, `INSERT`, `UPDATE`, `DELETE`). Breaks prepared statements across transaction boundaries and cannot be used for migrations.
>
> In our configuration, `DATABASE_URL` uses the Transaction Pooler (port 6543). `DIRECT_URL` uses either the Direct connection or Session Pooler (port 5432) to execute migration DDL.

> **Graceful degradation:** When `DATABASE_URL` is not set, the application boots successfully and returns a `"database": "not configured"` status on the health endpoint. This allows health checks and Swagger to work during early development before database credentials are configured.

---

## 5. Database Architecture & Multi-Tenant Invariants (Phase 2, Step 2a)

The database schema (`prisma/schema.prisma`) enforces multi-tenant integrity at the database engine level:

### 5.1. Relational Integrity Invariants

1. **Project-Organization Scoping:** `Project` enforces `@@unique([id, organizationId])`. `ProjectMember` references `(projectId, organizationId) â†’ Project(id, organizationId)`, guaranteeing that a project member can never point to a project belonging to another organization.

2. **Organization Member Scoping:** `ProjectMember` references `(organizationId, userId) â†’ OrganizationMember(organizationId, userId)`. A user cannot participate in a project unless they already exist as a member of that project's organization.

3. **Task-Project-Organization Scoping:** `Task` references `(projectId, organizationId) â†’ Project(id, organizationId)`, ensuring tasks are physically impossible to misallocate across tenants.

4. **Safe Task Assignee Deletion:** `Task.assigneeMemberId â†’ ProjectMember.id` with `onDelete: SetNull`. When a member is removed from a project, `assigneeMemberId` is safely nulled without affecting the required `projectId` or `organizationId` columns.

### 5.2. Custom SQL Integrity Constraints (applied during initial migration)

The database schema is augmented with production-hardened PostgreSQL triggers, check constraints, and partial unique indexes documented in [`prisma/custom-migration-sql.md`](prisma/custom-migration-sql.md):

| Constraint / Invariant | Database Mechanism | Concurrency Protection | Status |
| :--- | :--- | :--- | :--- |
| **Task Assignee Project Boundary** | `trg_validate_task_assignee_project` trigger | Locks referenced `project_members` row with `FOR SHARE` on INSERT / UPDATE of `assignee_member_id` or `project_id`. | Defined in SQL spec (Pending migration) |
| **Project Member Identity Immutability** | `trg_prevent_project_member_identity_mutation` trigger | Prevents mutating `project_members` identity columns (`project_id`, `organization_id`, `user_id`) on existing rows using `IS DISTINCT FROM`. Eliminates retroactive assignee impersonation and cross-project transfer vulnerabilities while preserving mutable role attributes (e.g. `project_role`). | Defined in SQL spec (Pending migration) |
| **Active Org Membership Gate** | `trg_validate_active_org_member` trigger | Locks `organization_members` row with `FOR SHARE` on project assignment. Rejects non-`ACTIVE` members. | Defined in SQL spec (Pending migration) |
| **Role System Consistency** | `chk_role_system_consistency` CHECK constraint | Enforces `(is_system = true AND org IS NULL) OR (is_system = false AND org IS NOT NULL)`. | Defined in SQL spec (Pending migration) |
| **System Role Name Uniqueness** | `idx_system_role_unique_name` partial index | Unique index on `roles(name) WHERE organization_id IS NULL`. Protects NULL system role names. | Defined in SQL spec (Pending migration) |
| **Role Ownership Immutability** | `trg_prevent_role_ownership_mutation` trigger | Prevents changing `is_system_role` or transferring `organization_id` on existing roles. | Defined in SQL spec (Pending migration) |
| **Cross-Tenant Role Assignment Gate** | `trg_validate_member_role_org` trigger | Locks `roles` row with `FOR SHARE`. Verifies custom roles belong to member's organization. | Defined in SQL spec (Pending migration) |
| **Hardened Profile Sync** | `on_auth_user_created` trigger | `SECURITY DEFINER` with `SET search_path = ''`, sanitized strings, and explicit NOT NULL checks. | Defined in SQL spec (Pending Supabase run) |
| **Runtime Request Authorization** | NestJS Guards (`OrgTenantGuard`, `ProjectAccessGuard`) | Evaluates active status on every HTTP/WS read and write operation. | **Pending Phase 3/4 implementation** |

### 5.3. Native PostgreSQL Enums

| Enum | Values |
| :--- | :--- |
| `UserStatus` | `ACTIVE`, `SUSPENDED`, `INACTIVE` |
| `OrgMemberStatus` | `INVITED`, `ACTIVE`, `SUSPENDED`, `INACTIVE` |
| `ProjectStatus` | `PLANNING`, `ACTIVE`, `PAUSED`, `ARCHIVED`, `COMPLETED` |
| `ProjectRole` | `LEAD`, `CONTRIBUTOR`, `VIEWER` |
| `TaskStatus` | `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED`, `DONE`, `CANCELLED` |
| `TaskPriority` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |

---

## 6. PrismaService & Database Connection (Phase 2, Step 2b)

### 6.1. Architecture

`PrismaService` (`src/database/prisma.service.ts`) extends `PrismaClient` and implements NestJS lifecycle hooks:

- **`onModuleInit()`** â€” Called when the application boots. Opens the PostgreSQL connection pool. If `DATABASE_URL` is not configured, logs a warning and continues (graceful degradation). In development mode, subscribes to Prisma query events and logs every SQL query to the NestJS logger for debugging.
- **`onModuleDestroy()`** â€” Called on graceful shutdown. Closes all open connections, preventing pool exhaustion on Supabase.

`PrismaModule` (`src/database/prisma.module.ts`) is decorated with `@Global()`. This means `PrismaService` is available for injection in every NestJS module without needing to import `PrismaModule` explicitly.

### 6.2. Using PrismaService in a Feature Module

Once Phase 3 and beyond are implemented, any service can inject `PrismaService` directly:

```typescript
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllOrganizations() {
    return this.prisma.organization.findMany({
      where: { deletedAt: null },
    });
  }
}
```

No additional `imports` array entry is needed in `OrganizationsModule` â€” `PrismaService` is global.

### 6.3. Health Endpoint DB Status

The `GET /api/v1/health` endpoint now reports database connection status:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "AI Engineering Workspace API",
    "version": "1.0.0",
    "database": "connected",
    "timestamp": "2026-11-04T..."
  }
}
```

| `database` value | Meaning |
| :--- | :--- |
| `"connected"` | `DATABASE_URL` is set and Prisma connected successfully |
| `"not configured"` | `DATABASE_URL` is not set â€” development mode without DB |

---

## 7. Swagger / OpenAPI Documentation

- Interactive UI: `http://localhost:4000/api/docs`
- Raw OpenAPI JSON: `http://localhost:4000/api/docs-json`

---

## 8. Completed Milestones

| Phase | Step | Description | Status |
| :--- | :--- | :--- | :--- |
| Phase 1 | Step 1 | NestJS app bootstrap, health endpoint | âœ… Complete |
| Phase 1 | Step 2 | Global ValidationPipe, HttpExceptionFilter, response transformer, Swagger | âœ… Complete |
| Phase 2 | Step 2a | Prisma 6 installation, schema design, multi-tenant composite constraints | âœ… Complete |
| Phase 2 | Step 2b | PrismaService + PrismaModule, DB integrity SQL documented, env config updated | âœ… Complete |
| Phase 2 | Step 2c | Initial database migration deployed to Supabase PostgreSQL and verified | âœ… Complete |
| Phase 2 | Step 2d | Supabase Auth profile-sync trigger (`on_auth_user_created`) installed and verified via Gmail test signup | âœ… Complete |
| Phase 3 | Step 3a | Production Dependency Security Audit and Safe Remediation | ðŸ”„ In Progress |
| Phase 3 | Step 3b | Supabase ES256 JWT Authentication Foundation (AuthService, JwtAuthGuard, AuthModule) | âœ… Complete |
| Phase 3 | Step 3c | Multi-Tenant Authorization Guards (OrgTenantGuard, ProjectTenantGuard, RolesGuard) | â³ Pending |

---

## 9. Production Dependency Security Audit & Remediation (Phase 3, Step 3a)

A security audit was conducted across the `@ai-workspace/api` dependency tree (Node.js 24, npm workspaces). Remediation is in progress.

### 9.1. Current Framework Versions
- **NestJS:** `@nestjs/core@10.4.22`, `@nestjs/common@10.4.22`, `@nestjs/platform-express@10.4.22`
- **Prisma:** `prisma@6.19.3`, `@prisma/client@6.19.3`
- **Zod:** `zod@4.6.7`
- **jose:** `jose@6.2.18`

### 9.2. Completed: Zod 4 Migration
Zod was upgraded from `3.25.76` to `4.6.7`, resolving advisory [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) (memory exhaustion on oversized constrained collections).

**Changes made:**
- `apps/api/package.json`: `"zod": "^3.24.1"` â†’ `"zod": "^4.6.7"`.
- `apps/api/src/config/env.config.ts`: `result.error.errors` â†’ `result.error.issues` (Zod 4 API change).

**Verified:**
- `npm run build --workspace=@ai-workspace/api` â€” passed (zero TypeScript errors).
- `npx prisma validate --schema prisma/schema.prisma` from `apps/api` â€” passed.
- Environment validation tested: defaults accepted, optional vars omitted, invalid URLs rejected, invalid PORT rejected, invalid NODE_ENV rejected, error messages use `result.error.issues` with readable path formatting.

### 9.3. Remaining Vulnerabilities (Pending Remediation)

`npm audit --omit=dev` reports **15 vulnerabilities (4 moderate, 11 high)** as of 2026-11-24.

The following production dependencies remain on vulnerable versions. No npm overrides or patches have been applied yet. `npm audit fix --force` has not been run.

| Package | Installed Version | Severity | Advisory IDs | Upstream Source |
| :--- | :--- | :--- | :--- | :--- |
| `body-parser` | `1.20.4` | High | GHSA-v422-hmwv-36x6, GHSA-27r3-jxmh-p828 | `@nestjs/platform-express@10.4.22` |
| `multer` | `2.0.2` | High | GHSA-xf7r-hgr6-v32p, GHSA-v52c-386h-88mc, GHSA-5528-5vmv-3xc2, GHSA-72gw-mp4g-v24j, GHSA-3p4h-7m6x-2hcm, GHSA-wc9g-mqfw-jrwm, GHSA-qvfw-j98x-7q72, GHSA-535w-7cp7-47q4, GHSA-q7qp-rjg7-q26m | `@nestjs/platform-express@10.4.22` |
| `lodash` | `4.17.21` | High | GHSA-r5fr-rjxr-66jc, GHSA-xxjr-mmjv-4gpg | `@nestjs/config@3.3.0`, `@nestjs/swagger@7.4.2` |
| `js-yaml` | `4.1.0` | High | GHSA-mh29-5h37-fv8m, GHSA-h67p-54hq-rp68, GHSA-52cp-r559-cp3m, GHSA-5p4m-2wfm-xmqj, GHSA-2883-xcg3-v3hh | `@nestjs/swagger@7.4.2` |
| `qs` | `6.14.3` | Moderate | GHSA-q8mj-m7cp-5q26, GHSA-x5fp-wj9c-mxmx, GHSA-4mjr-xmp4-gh2g, GHSA-6pq8-jhm2-2vcw | `body-parser`, `express@4.22.1` |
| `file-type` | `20.4.1` | Moderate | GHSA-5v7r-6r5c-r473, GHSA-j47w-4g3g-c36v | `@nestjs/common@10.4.22` |
| `deepmerge-ts` | `7.1.5` | High | GHSA-ggr8-5vv4-36mx | `@prisma/config@6.19.3` via `prisma@6.19.3` |
| `effect` | `3.21.0` | High | GHSA-7589-6fvf-x4pw | `@prisma/config@6.19.3` via `prisma@6.19.3` |
| `@nestjs/core` | `10.4.22` | Moderate | GHSA-36xv-jgw5-4q75 | Direct dependency (retained on NestJS 10; fix requires NestJS 12) |

### 9.4. Constraints & Next Steps
- **NestJS 10 retained.** Advisory GHSA-36xv-jgw5-4q75 is only resolved in `@nestjs/core@12.6.0`. Upgrading to NestJS 12 is a major breaking change.
- **Prisma 6 retained.** `deepmerge-ts` and `effect` vulnerabilities are transitive via `@prisma/config@6.19.3`.
- **Dev-only advisories excluded.** `npm audit --omit=dev` excludes `@nestjs/cli`, `ajv`, `glob`, `minimatch`, `picomatch`, `tmp`, and `webpack` (build-time only, not shipped in production).
- **Pending:** Evaluate npm `overrides` for safe semver-compatible patches to transitive dependencies (`body-parser`, `multer`, `lodash`, `js-yaml`, `qs`, `file-type`, `deepmerge-ts`, `effect`) without breaking NestJS 10 or Prisma 6.

### 9.5. Verification Commands
Run from the repository root:

```bash
# Audit production dependencies only
npm audit --omit=dev

# Build and validate
npm run build:shared
npm run prisma:validate --workspace=@ai-workspace/api
npm run prisma:generate --workspace=@ai-workspace/api
npm run build --workspace=@ai-workspace/api
```

---

## 10. Supabase ES256 JWT Authentication Foundation (Phase 3, Step 3b)

Phase 3 Step 3b establishes the stateless cryptographic authentication foundation for `@ai-workspace/api` using Supabase Auth asymmetric JSON Web Tokens (JWT).

### 10.1. Architecture & Security Implementation
- **Asymmetric ES256 Verification:** Supabase Auth tokens are signed using ECC P-256. Cryptographic verification is handled exclusively via `jose@6.2.18` enforcing `algorithms: ['ES256']`. Symmetric HMAC (`HS256`), `none`, and `SUPABASE_JWT_SECRET` are never used or trusted.
- **Remote JWKS Endpoint:** Public keys are fetched from `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` using `createRemoteJWKSet()` with in-memory caching (`cacheMaxAge: 10m`) and rotation cooldown (`cooldownDuration: 30s`).
- **Claim Validations:**
  - **Issuer:** Strictly validated against `${SUPABASE_URL}/auth/v1`.
  - **Audience:** Strictly validated against `authenticated`.
  - **Expiration:** Validated automatically by `jwtVerify`.
  - **Subject (`sub`):** Validated against a strict UUID format (`/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/`).
- **Hardened Bearer Extraction:**
  - Evaluates authorization headers with strict regex matching: `/^Bearer[ \t]+(\S+)$/i`.
  - Case-insensitive scheme (`bearer`, `Bearer`, `BEARER`).
  - Supports multiple space and tab whitespace separators.
  - Rejects missing, empty, or extra-token headers (`Bearer <token> extra`).
  - Fails closed on duplicate `Authorization` headers (array types) by rejecting non-string inputs.
- **Error Boundaries:**
  - **HTTP 401 Unauthorized:** Missing, empty, malformed, expired, invalid-signature tokens, or invalid claims.
  - **HTTP 503 Service Unavailable:** Upstream JWKS network/fetch unavailability when a valid cached key is absent.
  - **HTTP 500 Internal Server Error:** Missing server configuration (`SUPABASE_URL`) returns a safe generic message without leaking secrets.
- **Zero Sensitive Logging:** Bearer tokens, secrets, and raw Authorization headers are never logged.
- **Stateless Separation:** No database access or Prisma queries occur during JWT verification. Database profile status and tenant checks are strictly decoupled for downstream authorization guards (Step 3c).
- **Scope:** `JwtAuthGuard` is exported by `AuthModule` for explicit controller/route decoration and is **not registered globally**.

### 10.2. Components & Artifacts
- `AuthService` (`apps/api/src/auth/auth.service.ts`): Reusable remote JWKS resolver and token verification engine.
- `JwtAuthGuard` (`apps/api/src/auth/guards/jwt-auth.guard.ts`): CanActivate guard extracting Bearer tokens and attaching verified identities to `request.user`. Respects `@Public()` metadata.
- `AuthModule` (`apps/api/src/auth/auth.module.ts`): Registers and exports `AuthService` and `JwtAuthGuard`; imported into `AppModule`.
- `@Public()` (`apps/api/src/auth/decorators/public.decorator.ts`): Custom decorator marking public routes (`isPublic` metadata).
- `@CurrentUser()` (`apps/api/src/auth/decorators/current-user.decorator.ts`): Custom parameter decorator extracting verified user context or sub-properties from `request.user`.
- `AuthenticatedUser` (`apps/api/src/auth/interfaces/authenticated-user.interface.ts`): Readonly interface (`id: string`, optional `email?: string`, optional `role?: string`, `appMetadata: Readonly<Record<string, unknown>>`, `userMetadata: Readonly<Record<string, unknown>>`) with frozen empty-object defaults.

### 10.3. Verification & Test Suite
Unit tests are implemented natively using Node.js's built-in test runner in `apps/api/test/auth.test.js`, testing with ephemeral in-memory P-256 keypairs with zero network or database dependencies:
- **Test execution:** `node --test apps/api/test/auth.test.js`
- **Result:** **14 passing, 0 failing** (0 errors).
- **Scenarios covered:**
  1. Valid ES256 token verification & guard attachment.
  2. Untrusted / invalid P-256 signature rejection.
  3. Expired token rejection.
  4. Wrong issuer rejection.
  5. Wrong audience rejection.
  6. Unsupported algorithm (HS256) rejection.
  7. Invalid UUID subject rejection.
  8. Missing / malformed Bearer token rejection.
  8b. Bearer token whitespace variants (multiple spaces, tabs, case-insensitivity) acceptance.
  9. `@Public()` route bypass.
  10. Missing `SUPABASE_URL` configuration safe 500.
  11. JWKS network/fetch failure 503 Service Unavailable.
  12. Missing email and metadata safe defaults (frozen objects).
- **Build verification:** `npm run build --workspace=@ai-workspace/api` passed with zero TypeScript errors.

---

## 11. Initial Database Migration Specification (Phase 2, Step 2c)

The initial migration has been synthesized locally in `apps/api/prisma/migrations/20261107120000_init/`:

```
apps/api/prisma/migrations/
â”œâ”€â”€ migration_lock.toml              # Identifies provider as "postgresql"
â””â”€â”€ 20261107120000_init/
    â””â”€â”€ migration.sql                # Complete atomic DDL (Prisma baseline + custom triggers)
```

### 11.1. Transaction & Execution Architecture
* **Explicit Transaction Boundaries:** The migration is wrapped in explicit `BEGIN;` and `COMMIT;` blocks, guaranteeing that all 10 tables, 6 enums, 19 indexes, 17 foreign keys, 5 triggers, 10 RLS-enabled tables with default-deny behavior and zero client-facing policies, and 2 check/unique constraints deploy atomically. If any statement encounters an error, the entire migration rolls back without leaving partial tables.
* **All Statements Transaction-Compatible:** Zero non-transactional statements (`CREATE INDEX CONCURRENTLY`, `VACUUM`, `CREATE DATABASE`) are present.
* **Separation of Supabase Auth Schema:** In accordance with tenant architecture, the Supabase Auth profile synchronization trigger (`on_auth_user_created`) resides on `auth.users` and is managed separately via the Supabase Dashboard SQL Editor, keeping Prisma's migration scope strictly contained to the `public` schema.

### 11.2. Custom PostgreSQL Triggers (5 Triggers)
The migration includes 5 custom triggers enforcing tenant boundary invariants and immutability:
1. `trg_prevent_role_ownership_mutation` on `public.roles`: Protects system roles and prevents transferring custom roles between organizations (`BEFORE UPDATE OF organization_id, is_system_role`).
2. `trg_validate_member_role_org` on `public.organization_members`: Validates that assigned custom roles belong to the same organization, using `FOR SHARE` row locking against concurrent role reassignment (`BEFORE INSERT OR UPDATE OF role_id, organization_id`).
3. `trg_validate_active_org_member` on `public.project_members`: Validates that users added to projects hold an `ACTIVE` organization membership, using `FOR SHARE` row locking against concurrent status changes (`BEFORE INSERT OR UPDATE OF organization_id, user_id`).
4. `trg_prevent_project_member_identity_mutation` on `public.project_members`: Enforces complete immutability of `project_id`, `organization_id`, and `user_id` using `IS DISTINCT FROM`, preventing historical task assignment corruption (`BEFORE UPDATE OF project_id, organization_id, user_id`).
5. `trg_validate_task_assignee_project` on `public.tasks`: Validates that task assignees belong to the same project as the task, using `FOR SHARE` row locking (`BEFORE INSERT OR UPDATE OF assignee_member_id, project_id`).

### 11.3. Row Level Security (RLS) Strategy & Defense-in-Depth
* **Enabled on All 10 Public Tables:** `ALTER TABLE public.<table_name> ENABLE ROW LEVEL SECURITY;` is executed for all ten tables (`profiles`, `organizations`, `roles`, `permissions`, `role_permissions`, `organization_members`, `projects`, `project_members`, `tasks`, `task_comments`).
* **Default-Deny for Client SDKs:** Because zero permissive client policies (`CREATE POLICY`) are created, any direct request via PostgREST, Supabase Studio client libraries, or the `anon` / `authenticated` roles is rejected (`DENY ALL`).
* **No `FORCE ROW LEVEL SECURITY`:** `FORCE ROW LEVEL SECURITY` is intentionally omitted so the database owner connection used by Prisma (`postgres` user) retains unhindered administrative access.
* **Privilege Revocation:** Direct table privileges (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) are explicitly revoked from `PUBLIC`, `anon`, and `authenticated`. Additionally, `EXECUTE` privileges on all 5 custom trigger functions are revoked from `PUBLIC`, `anon`, and `authenticated`.
* **NestJS Tenant Guards Remain Mandatory:** RLS provides perimeter defense against direct database exposure via PostgREST. Application-level multi-tenancy authorization and fine-grained data isolation are part of the planned NestJS enforcement architecture. JwtAuthGuard is implemented in Phase 3 Step 3b; OrgTenantGuard, ProjectTenantGuard, and RBAC guards are planned for Phase 3 Step 3c and are not yet implemented.

### 11.4. Deployment Status
* **Current Status:** Successfully deployed to Supabase PostgreSQL via `npx prisma migrate deploy`. All 10 tables, 6 enums, 19 indexes, 17 foreign keys, 5 triggers, RLS on all 10 tables, and privilege revocations were applied atomically. The Supabase Auth profile synchronization trigger (`on_auth_user_created`) was installed separately via the Supabase SQL Editor and verified with a Gmail test signup that created a matching `public.profiles` row with the correct UUID.

---

## 12. Service Unavailable Error Contract & Safe Database Error Mapping (Phase 3, Step 3c - Slice 1)

As part of the initial authorization foundation for Phase 3 Step 3c, the shared error envelope and global exception filter were enhanced to support safe `SERVICE_UNAVAILABLE` mapping without exposing internal database details:

### 12.1. Shared Error Contract
- `ApiErrorCode.SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE'` added to `packages/shared/src/contracts/api-response.contract.ts`.
- Mapped in `HttpExceptionFilter` when `HttpStatus.SERVICE_UNAVAILABLE` (503) is encountered.

### 12.2. Prisma Connectivity Error Mapping
Prisma exceptions are intercepted in the global `HttpExceptionFilter` (`apps/api/src/common/filters/http-exception.filter.ts`). Only verified temporary infrastructure and connectivity failures are mapped to HTTP 503:
- **`PrismaClientKnownRequestError` with verified connectivity codes:**
  - `P1001`: Can't reach database server (network partition, host down, DNS unreachable).
  - `P1002`: Database server reached but connection timed out during handshake.
  - `P1017`: Server has closed the connection (backend restart, socket severed).
  - `P2024`: Timed out trying to acquire a connection from the pool (pool starvation).
- **`PrismaClientInitializationError` with verified connectivity code:**
  - Mapped to 503 only when its actual `errorCode` is in `{ P1001, P1002, P1017 }`.
  - Initialization errors without a verified connectivity code (or missing code) fall through to 500.

**Explicitly excluded from 503:**
- `P1000` (authentication failed / invalid database credentials): permanent configuration error, mapped to 500.
- `P1008` (operations timed out / statement timeout): query performance/timeout concern, mapped to 500.
- `PrismaClientRustPanicError` (native query engine crash): internal engine crash, mapped to sanitized 500.
- Data and domain constraint errors (`P2002`, `P2003`, `P2025`): fall through to standard application error handling.
- Unknown Prisma error codes (e.g. `P9999`) and duck-typed objects with forged `code` properties: fall through to 500.

### 12.3. Zero Leakage of Database Internals & Sanitized Logging
Responses and server logs for all database exceptions are strictly sanitized:
- **Client responses for connectivity failures (503):**
  - HTTP Status: `503 Service Unavailable`
  - Code: `SERVICE_UNAVAILABLE`
  - Message: `"Database service is temporarily unavailable. Please retry shortly."`
- **Client responses for other database failures (500):**
  - HTTP Status: `500 Internal Server Error`
  - Code: `INTERNAL_SERVER_ERROR`
  - Message: `"An unexpected internal server error occurred."`
- **Comprehensive Server-Side Logging Security:**
  - All recognized Prisma exceptions (`PrismaClientKnownRequestError`, `PrismaClientUnknownRequestError`, `PrismaClientRustPanicError`, `PrismaClientInitializationError`, `PrismaClientValidationError`) are intercepted by a dedicated handler before the generic `instanceof Error` fallback.
  - Raw `exception.message`, database connection URLs, usernames, passwords, SQL statements, query parameters, and stack traces are **never** logged on ANY Prisma exception path.
  - Logs capture strictly safe metadata: a fixed message, a verified Prisma error code if available (e.g., `code: P1001`, `code: P1000`), and a safe error category (`known request error`, `initialization error`, `engine panic`, etc.).

---

## 13. User Account Status Verification Guard (Phase 3, Step 3c - Slice 2)

As part of the multi-tenant authorization guard chain, `UserStatusGuard` verifies that the authenticated caller holds an active profile before any tenant- or project-level resources can be accessed:

### 13.1. Architecture & Execution
- **Location:** `apps/api/src/auth/guards/user-status.guard.ts`
- **Dependency Injection:** Injects `Reflector` and `PrismaService`. Exported via `AuthModule`.
- **Public Route Bypass:** Evaluates `@Public()` metadata via `Reflector.getAllAndOverride<boolean>()`. Bypasses database queries completely for public routes.
- **Strict Identity Scoping:** Uses `request.user.id` verified by `JwtAuthGuard`. Request body or client-supplied IDs are never read. If `request.user` is missing or invalid, rejects safely with `401 Unauthorized` without querying the database.
- **Minimal Query Surface:** Performs a scoped lookup (`prisma.profile.findUnique({ where: { id: user.id }, select: { status: true } })`) querying strictly the `status` enum field.

### 13.2. Uniform Error Boundaries & Non-Disclosure
- Requires `profile.status === UserStatus.ACTIVE`.
- Rejects missing profiles, `SUSPENDED` profiles, and `INACTIVE` profiles with an identical HTTP 403 Forbidden error:
  `"User account is inactive or unauthorized."`
- Prevents user-enumeration or status-probing side-channels by not disclosing whether an account is non-existent vs. suspended vs. inactive.
- Zero logging of PII, email, profile metadata, or token claims.
- Database connectivity failures are allowed to bubble directly to `HttpExceptionFilter` (yielding HTTP 503 rather than false authorization failure or silent bypass).
- **Scope Notice:** This guard verifies account status only. Tenant (`OrgTenantGuard`), project (`ProjectTenantGuard`), and granular RBAC guards are part of subsequent Step 3c slices and are not yet implemented. This guard is not globally registered.

---

## 14. Organization Tenant Boundary Guard (Phase 3, Step 3c - Slice 3)

As part of the multi-tenant isolation layer, `OrgTenantGuard` enforces top-level tenant boundaries by verifying that the authenticated caller holds an active membership in the requested organization:

### 14.1. Architecture & Execution
- **Location:** `apps/api/src/auth/guards/org-tenant.guard.ts`
- **Context Contract:** `apps/api/src/auth/interfaces/org-context.interface.ts` (`OrgContext`)
- **Dependency Injection:** Injects `Reflector` and `PrismaService`. Exported via `AuthModule`.
- **Public Route Bypass:** Respects `@Public()` metadata. If present, bypasses tenant checks without attaching false organization context.
- **Fail-Closed on Unauthenticated Context:** Rejects requests with missing or invalid `request.user` with `401 Unauthorized` without querying the database.
- **Route Parameter Resolution:** Resolves organization ID exclusively from route parameters (`:orgId` or `:organizationId`). Request bodies, query parameters, and custom headers are strictly ignored and cannot override tenant context.
- **UUID Pre-Validation:** Validates route parameter against UUID v4 regex before issuing database queries; invalid or missing IDs fail immediately with `404 Not Found`.

### 14.2. Active Membership Enforcement & Non-Disclosure
- **Database Query:** Uses composite unique constraint `findUnique({ where: { uq_org_member: { organizationId, userId } } })`.
- **Soft-Delete Protection:** Inspects `organization.deletedAt`. Rejects soft-deleted organizations with `404 Not Found`.
- **Cross-Tenant Non-Disclosure:** If the caller has no membership record for the organization ID, returns `404 Not Found` (identical to non-existent organization), preventing callers from discovering organization existence across tenant boundaries.
- **Membership Status:** Requires `member.status === OrgMemberStatus.ACTIVE`. Rejects `INVITED`, `SUSPENDED`, or `INACTIVE` memberships with `403 Forbidden` (`"Organization membership is inactive or unauthorized."`).

### 14.3. Verified Request Context (`request.orgContext`)
Upon successful authorization, attaches an immutable, frozen `OrgContext` to the request object:
```typescript
request.orgContext = Object.freeze({
  organizationId: string,
  organizationMemberId: string,
  roleId: string,
  roleName: string,
  isSystemRole: boolean,
});
```
This verified context serves as the trusted source of tenant and role identity for downstream guards (`PermissionsGuard`, `ProjectTenantGuard`) and controllers, eliminating duplicate database lookups.

### 14.4. Intended Guard Composition & Current Enforcement Coverage
- **Intended Pipeline Order:**
  1. `JwtAuthGuard`: Verifies ES256 JWT, sets `request.user`.
  2. `UserStatusGuard`: Verifies user profile `status === ACTIVE`.
  3. `OrgTenantGuard`: Resolves route `:orgId`, verifies active membership, sets `request.orgContext`.
  4. `PermissionsGuard` / `ProjectTenantGuard`: Evaluates permissions and project ACLs.
- **Current Enforcement Coverage:** `OrgTenantGuard` is registered and exported from `AuthModule` as an isolated, composable component. It is **not registered globally** and is **not yet bound to nonexistent feature controllers**. Project access, task execution, RBAC enforcement, and ownership transfer logic belong to subsequent slices.

---

## 15. Project Tenant Boundary Guard (Phase 3, Step 3c - Slice 4)

As part of the multi-tenant isolation layer, `ProjectTenantGuard` establishes project-level tenant membership within an organization already authenticated by `OrgTenantGuard`:

### 15.1. Architecture & Execution
- **Location:** `apps/api/src/auth/guards/project-tenant.guard.ts`
- **Context Contract:** `apps/api/src/auth/interfaces/project-context.interface.ts` (`ProjectContext`)
- **Dependency Injection:** Injects `Reflector` and `PrismaService`. Exported via `AuthModule`.
- **Public Route Bypass:** Respects `@Public()` metadata. If present, bypasses project checks without attaching unverified `projectContext`.
- **Fail-Closed on Unauthenticated Context:** Rejects requests with missing or invalid `request.user` (including non-UUID values) with `401 Unauthorized` without querying the database.
- **Fail-Closed on Missing Organization Context:** Requires prerequisite `request.orgContext` (with a valid UUID `organizationId`) established by `OrgTenantGuard`. Rejects missing/malformed context with `403 Forbidden` (`"Organization context required."`).
- **Route Parameter Resolution:** Resolves project ID exclusively from `request.params.projectId`. Generic `:id` parameters, request bodies, query strings, and custom headers are strictly ignored and cannot override project context.
- **UUID Pre-Validation:** Validates route parameter against UUID v4 regex before issuing database queries; invalid or missing IDs fail immediately with `404 Not Found`.

### 15.2. Project Membership Enforcement & Non-Disclosure
- **Database Query:** Uses composite unique constraint `uq_project_user: { projectId, userId }` and explicitly scopes `organizationId: orgContext.organizationId`.
- **Dual Tenant Boundary Verification:** Explicitly verifies that both `member.organizationId` and `member.project.organizationId` match `orgContext.organizationId`.
- **Soft-Delete Protection:** Inspects `project.deletedAt`. Rejects soft-deleted projects with `404 Not Found`.
- **Non-Disclosure (Information Disclosure Mitigation):** Missing `ProjectMember` records, non-existent projects, cross-organization projects, and soft-deleted projects all return an identical `404 Not Found` (`"Project not found."`), preventing callers from discovering project existence across organizations or projects they lack membership in.
- **Strict Membership Requirement:** Organization membership alone does not grant project access; callers must have an explicit `ProjectMember` record.
- **Project Roles Supported:** Supports `ProjectRole.LEAD`, `ProjectRole.CONTRIBUTOR`, and `ProjectRole.VIEWER`.

### 15.3. Verified Request Context (`request.projectContext`)
Upon successful authorization, attaches an immutable, frozen `ProjectContext` to the request object:
```typescript
request.projectContext = Object.freeze({
  projectId: string,
  organizationId: string,
  projectMemberId: string,
  projectRole: ProjectRole,
});
```
This verified context serves as the trusted source of project identity and role for downstream guards (e.g. `PermissionsGuard`, task authorization guards) and controllers, eliminating duplicate database lookups.

### 15.4. Intended Guard Composition & Current Enforcement Coverage
- **Intended Pipeline Order:**
  1. `JwtAuthGuard`: Verifies ES256 JWT, sets `request.user`.
  2. `UserStatusGuard`: Verifies user profile `status === ACTIVE`.
  3. `OrgTenantGuard`: Resolves route `:orgId`, verifies active membership, sets `request.orgContext`.
  4. `ProjectTenantGuard`: Resolves route `:projectId`, verifies project membership, sets `request.projectContext`.
  5. `PermissionsGuard` / Task Authorization Guards: Evaluates granular action permissions.
- **Current Enforcement Coverage:** `ProjectTenantGuard` is registered and exported from `AuthModule` as an isolated, composable component. It is **not registered globally** and is **not yet bound to nonexistent feature controllers**. Task authorization, RBAC permission evaluation, and ownership transfer logic belong to subsequent slices.

---

## 16. RBAC Permission Catalog & Safe Seed Infrastructure (Phase 3, Step 3c - Slice 5)

To prepare for role-based authorization guards, the foundational permission catalog and safe seed infrastructure establish canonical platform roles and permission mappings.

### 16.1. Approved Initial Permission Catalog
Defined in `@ai-workspace/shared` (`packages/shared/src/contracts/permissions.contract.ts`):
- **`projects:read_all`** (`PermissionCode.PROJECTS_READ_ALL`): Read-only access to all projects within the organization, bypassing explicit project membership.
- **`projects:manage_all`** (`PermissionCode.PROJECTS_MANAGE_ALL`): Full management and governance over all projects within the organization (updates, status changes, archiving).

### 16.2. Canonical System Role Matrix
The seed infrastructure defines the mapping truth for the three platform system roles (`organization_id = NULL`, `is_system_role = TRUE`):

| Canonical Role | `projects:read_all` | `projects:manage_all` |
|:---|:---:|:---:|
| **`OWNER`** | âœ… Yes | âœ… Yes |
| **`ADMIN`** | âœ… Yes | âœ… Yes |
| **`MEMBER`** | âŒ No | âŒ No |

*Note: Task execution permissions are not part of this catalog because task execution strictly requires explicit `ProjectMember` membership with an appropriate `ProjectRole` (`LEAD`, `CONTRIBUTOR`), which organization permissions cannot bypass.*

### 16.3. Seed Architecture & Multi-Tenant Safety Boundaries
The seed script (`apps/api/prisma/seed.ts`) exports `seedRbac(prisma)` and adheres to strict safety invariants:
1. **Transaction-Scoped Advisory Lock:** Acquires a PostgreSQL transaction-scoped advisory lock (`SELECT pg_advisory_xact_lock(8294719371059281);`) at the start of the transaction. This prevents concurrent seed executions from interleaving or racing during mapping deletion and recreation.
2. **Partial-Index Conflict Resolution:** Upserts canonical system roles using parameterized `$executeRaw` targeting the partial unique index:
   `ON CONFLICT (name) WHERE organization_id IS NULL DO UPDATE SET description = EXCLUDED.description`.
   System role ownership (`is_system_role = TRUE`, `organization_id = NULL`) cannot be mutated.
3. **Idempotent Permission Upsert:** Upserts the permission catalog targeting the unique `code` index.
4. **Strict Canonical Isolation:** Resolves the exact IDs for `OWNER`, `ADMIN`, and `MEMBER`. Mapping deletion (`deleteMany`) is strictly filtered to these three resolved IDs. **Custom organization roles and non-canonical system roles are never touched or modified.**
5. **Atomic Rollback:** Wrapped in a single interactive transaction (`prisma.$transaction`). Any resolution failure (e.g. failing to resolve all 3 roles or 2 permissions) or database error triggers an automatic, complete rollback.

### 16.4. Testing & Execution
- **Unit Testing:** `apps/api/test/rbac-seed.test.js` tests the seed algorithm, mapping isolation, empty-array guards, and rollback behavior using in-memory transactional mocks.
- **Disposable PostgreSQL Integration Testing:** `apps/api/test/rbac-seed.integration.test.js` boots an isolated, ephemeral PostgreSQL cluster on a dynamic port in a temporary directory, runs the full database migration, tests the partial-index `ON CONFLICT` execution, idempotency, custom-role preservation, non-canonical role preservation, and concurrent advisory-lock serialization.
- **Execution Warning:** Running `npm run prisma:seed` (`prisma db seed`) executes against the database configured in the active environment. **The seed script has NOT been executed against the live Supabase database.**

---

## 17. PermissionsGuard & `@RequirePermissions` (Phase 3, Step 3c - Slice 5C.2)

Organization-level RBAC enforcement is provided by `PermissionsGuard` (`apps/api/src/auth/guards/permissions.guard.ts`) and the `@RequirePermissions(...permissions)` decorator (`apps/api/src/auth/decorators/require-permissions.decorator.ts`).

### 17.1. Decorator & Semantics
- `@RequirePermissions(...permissions: PermissionCode[])` attaches `REQUIRED_PERMISSIONS_KEY` metadata using `PermissionCode` from `@ai-workspace/shared`.
- **ALL Semantics:** A route requires **all** listed permissions (`every()`).
- **Fail-Closed Metadata:** Routes without `@RequirePermissions` pass through (`undefined` metadata). Empty, malformed, or unknown permission metadata throws `500 InternalServerErrorException`.

### 17.2. Runtime Resolution & Boundaries
- **Required Guard Ordering:** `@UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, PermissionsGuard)` (not globally registered).
- **Direct DB Resolution (No Caching):** On every guarded request, `PermissionsGuard` queries `OrganizationMember -> Role -> RolePermission -> Permission` in PostgreSQL using `request.user.id` and `request.orgContext.organizationId`. JWT claims and `orgContext.roleName` are never trusted for authorization.
- **Project Membership Boundary:** `PermissionsGuard` evaluates organization-level permissions only. `ProjectTenantGuard` remains a separate boundary and is not bypassed.
- **Seed Status:** No live RBAC seed execution has occurred against Supabase.

---

## 18. ProjectAccessPolicy & `ProjectAccessGuard` (Phase 3, Step 3c - Slice 5D.2)

Project-level access combining explicit `ProjectMember` membership with organization-level permissions is enforced by `ProjectAccessPolicy` (`apps/api/src/auth/policies/project-access.policy.ts`), `ProjectAccessGuard` (`apps/api/src/auth/guards/project-access.guard.ts`), and `@RequireProjectAccess(mode)` (`apps/api/src/auth/decorators/require-project-access.decorator.ts`).

### 18.1. Access Modes
- **`READ`:** Allowed for any active `ProjectMember` (`LEAD`, `CONTRIBUTOR`, `VIEWER`), OR organization roles with `projects:read_all` or `projects:manage_all`. Archived projects remain readable; soft-deleted projects return `404`.
- **`GOVERN` & `MANAGE_MEMBERS`:** Allowed for `ProjectMember` with `LEAD` role, OR organization roles with `projects:manage_all`. Blocked (`403`) on `ARCHIVED` projects.
- **Task Execution Boundary:** Task execution remains strictly governed by `ProjectTenantGuard` (`LEAD` or `CONTRIBUTOR` only). Organization-level permissions (`projects:read_all`, `projects:manage_all`) never grant `ProjectMember` membership or task execution.

### 18.2. Guard Ordering & Non-Disclosure
- **Required Guard Ordering:** `@UseGuards(JwtAuthGuard, UserStatusGuard, OrgTenantGuard, ProjectAccessGuard)`.
- **Non-Disclosure:** Missing projects, cross-tenant projects, soft-deleted projects, and unauthorized non-member reads return `404 Not Found`. Known project members with insufficient governance roles return `403 Forbidden`.

---

## 19. Organizations Module (Phase 4, Step 4.2)

Core organization lifecycle management is provided by `OrganizationsModule` (`apps/api/src/organizations/`).

### 19.1. Endpoints & Authorization
| Method & Path | Guards | Role Requirement |
|---|---|---|
| `POST /api/v1/organizations` | `JwtAuthGuard`, `UserStatusGuard` | Any active user (enrolled as `OWNER`) |
| `GET /api/v1/organizations` | `JwtAuthGuard`, `UserStatusGuard` | Active member orgs only (`deletedAt: null`) |
| `GET /api/v1/organizations/:orgId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard` | Active organization member |
| `GET /api/v1/organizations/:orgId/members` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard` | Active organization member (`search?`, `limit?` default 50 max 100, `offset?` default 0) |
| `PATCH /api/v1/organizations/:orgId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard` | Canonical `OWNER` or `ADMIN` |
| `DELETE /api/v1/organizations/:orgId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard` | Canonical `OWNER` only (soft-delete) |

### 19.2. Transaction & Error Behavior
- `POST /api/v1/organizations` runs inside a single `prisma.$transaction`, looking up the canonical `OWNER` system role (`name = 'OWNER', isSystemRole = true, organizationId = null`), creating the organization, and enrolling the creator as an `ACTIVE` `OrganizationMember`.
- Duplicate `slug` (`P2002`) maps to `409 Conflict`. Empty `PATCH` payloads are rejected with `400 Bad Request`.

---

## 20. Projects Module (Phase 4, Step 4.4.1)

Core project lifecycle management is provided by `ProjectsModule` (`apps/api/src/projects/`), scoped under `/api/v1/organizations/:orgId/projects`.

### 20.1. Endpoints & Authorization
| Method & Path | Guards | Access Requirement |
|---|---|---|
| `POST /api/v1/organizations/:orgId/projects` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard` | Any active organization member (creator enrolled as `ProjectRole.LEAD`) |
| `GET /api/v1/organizations/:orgId/projects` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard` | Explicit `ProjectMember` OR `projects:read_all` / `projects:manage_all` |
| `GET /api/v1/organizations/:orgId/projects/:projectId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectAccessGuard` | `@RequireProjectAccess('READ')` |
| `PATCH /api/v1/organizations/:orgId/projects/:projectId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectAccessGuard` | `@RequireProjectAccess('GOVERN')` (`name` and `description` only) |
| `DELETE /api/v1/organizations/:orgId/projects/:projectId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectAccessGuard` | `@RequireProjectAccess('GOVERN')` (soft-delete only) |

### 20.2. Transaction & Lifecycle Behavior
- `POST` runs inside `prisma.$transaction`, creating the project and enrolling the creator as `ProjectRole.LEAD`. Duplicate `(organizationId, slug)` (`P2002`) maps to `409 Conflict`.
- `ARCHIVED` projects remain readable (`READ`) but governance (`PATCH` / `DELETE`) is blocked (`403 Forbidden`) by `ProjectAccessPolicy`.
- Soft-deleted projects (`deletedAt !== null`) return `404 Not Found`.

### 20.3. Project Membership Management (Phase 4, Step 4.5)
| Method & Path | Guards | Access Requirement |
|---|---|---|
| `GET /api/v1/organizations/:orgId/projects/:projectId/members` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectAccessGuard` | `@RequireProjectAccess('READ')` |
| `POST /api/v1/organizations/:orgId/projects/:projectId/members` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectAccessGuard` | `@RequireProjectAccess('MANAGE_MEMBERS')` |
| `PATCH /api/v1/organizations/:orgId/projects/:projectId/members/:userId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectAccessGuard` | `@RequireProjectAccess('MANAGE_MEMBERS')` |
| `DELETE /api/v1/organizations/:orgId/projects/:projectId/members/:userId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectAccessGuard` | `@RequireProjectAccess('MANAGE_MEMBERS')` |

- **Project Roles:** `LEAD`, `CONTRIBUTOR` (default on add), `VIEWER`.
- **Final-LEAD Invariant:** Role demotion and member removal acquire a PostgreSQL `FOR UPDATE` row lock on the parent `projects` row inside `prisma.$transaction` before counting `LEAD`s, rejecting any concurrent or sequential attempt to remove/demote the final `LEAD` with `409 Conflict`.

---

## 21. Tasks Module (Phase 4, Step 4.6)

Project-scoped task management is provided by `TasksModule` (`apps/api/src/tasks/`), nested under `/api/v1/organizations/:orgId/projects/:projectId/tasks`.

### 21.1. Endpoints & Authorization
| Method & Path | Guards | Role Requirement |
|---|---|---|
| `POST /api/v1/organizations/:orgId/projects/:projectId/tasks` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | `LEAD`, `CONTRIBUTOR` |
| `GET /api/v1/organizations/:orgId/projects/:projectId/tasks` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | `LEAD`, `CONTRIBUTOR`, `VIEWER` |
| `GET /api/v1/organizations/:orgId/projects/:projectId/tasks/:taskId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | `LEAD`, `CONTRIBUTOR`, `VIEWER` |
| `PATCH /api/v1/organizations/:orgId/projects/:projectId/tasks/:taskId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | `LEAD`, `CONTRIBUTOR` |
| `DELETE /api/v1/organizations/:orgId/projects/:projectId/tasks/:taskId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | `LEAD` only (`204 No Content`) |

### 21.2. Behavior & Integrity
- **Explicit Membership Required:** All task routes use `ProjectTenantGuard`; organization-wide permissions (`projects:read_all`, `projects:manage_all`) do not grant task execution access.
- **Task Numbering & Archival:** Mutations acquire a `FOR UPDATE` lock on the parent `projects` row inside `prisma.$transaction`, rejecting `ARCHIVED` projects (`403 Forbidden`) and computing sequential `taskNumber` (`MAX(task_number) + 1`).
- **Assignment & Deletion:** `assigneeMemberId` must belong to the same project with an `ACTIVE` organization membership (also enforced by `trg_validate_task_assignee_project`). Tasks are hard-deleted (matching the schema).

---

## 22. Task Comments Module (Phase 4, Step 4.7)

Task-scoped comments are provided by `TaskCommentsModule` (`apps/api/src/task-comments/`), nested under `/api/v1/organizations/:orgId/projects/:projectId/tasks/:taskId/comments`.

### 22.1. Endpoints & Authorization
| Method & Path | Guards | Role Requirement |
|---|---|---|
| `GET /comments` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | `LEAD`, `CONTRIBUTOR`, `VIEWER` |
| `POST /comments` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | `LEAD`, `CONTRIBUTOR` (`isAiGenerated: false`) |
| `PATCH /comments/:commentId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | Comment author only (`LEAD` or `CONTRIBUTOR`) |
| `DELETE /comments/:commentId` | `JwtAuthGuard`, `UserStatusGuard`, `OrgTenantGuard`, `ProjectTenantGuard` | Comment author (`LEAD`/`CONTRIBUTOR`) or project `LEAD` (`204 No Content`) |

### 22.2. Validation, Ordering & Lifecycle
- **Content:** Required, trimmed, 1–10,000 characters.
- **Pagination & Sorting:** `limit` default 50 (max 100), `offset` default 0, ordered ascending by `createdAt`, then `id`.
- **Lifecycle:** Hard-delete only. `ARCHIVED` projects allow reads (`GET`) and block mutations (`403 Forbidden`).