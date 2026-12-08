# Client Management

The directory at `/clients` gives Admin and Superadmin accounts access to client records with `clients:read`. Creation additionally requires `clients:create`, granted to these same two roles. Staff and User accounts cannot access it. It follows Employee Management's layout with name/email search, Active/Inactive filtering, sorting and server pagination (10 records per page). The default order is newest registered first; an account ID tie-breaker keeps equal values ordered consistently. Narrow screens use stacked rows and a sort selector.

The eye action opens the client's details drawer. The drawer loads current account details, displays related record counts in Overview, and provides working tabs with paginated records. It preserves directory filters, sorting and page, closes with Escape or its close button, and restores focus to the row action. On phones it fills the screen. Each read has loading, empty and retryable error states; superseded responses cannot overwrite a newer selection. The header provides Create Client. Row actions follow the current account state and the administrator's page grants. Forms use the existing admin dialog styling and retain entered values on failure. Successful creation refreshes the directory and displays a confirmation toast.

## Account fields

Clients are existing `User` records with `role = USER`. The directory lists accounts with `accountDeletedAt = null`, including inactive accounts. Archive lists accounts with an archive timestamp. Staff/Admin/Superadmin accounts do not appear. The related-record tables are added by `20261027100000_client_related_records`.

| Directory field | Account field   | Missing value                 |
| --------------- | --------------- | ----------------------------- |
| Client name     | `fullName`      | Name not provided             |
| Email address   | `email`         | Required by account schema    |
| Contact number  | `contactNumber` | Not provided                  |
| Account status  | `isActive`      | Active or Inactive            |
| Date registered | `createdAt`     | Displayed in Asia/Manila time |

The response contains only `id`, `fullName`, `email`, `contactNumber`, `isActive` and `createdAt`. The database query explicitly selects these fields; password hashes, session tokens and permission details are excluded.

## API

`GET /api/clients` requires a valid bearer session and `clients:read`. Admin and Superadmin receive that permission. Staff and User receive 403, missing/invalid sessions receive 401, malformed filters receive 400, and an unavailable database receives 503. Responses use `Cache-Control: no-store`.

| Parameter   | Accepted values                                                            | Default     |
| ----------- | -------------------------------------------------------------------------- | ----------- |
| `search`    | Trimmed string, up to 100 characters; case-insensitive name or email match | Empty       |
| `archived`  | `true`, `false`, or empty                                                  | `false`     |
| `status`    | `ACTIVE`, `INACTIVE`, or empty                                             | All         |
| `sortBy`    | `fullName`, `email`, `isActive`, `createdAt`                               | `createdAt` |
| `sortOrder` | `asc`, `desc`                                                              | `desc`      |
| `page`      | Integer from 1 to 1,000,000                                                | `1`         |

Repeated or structured values for supported parameters are invalid. Unknown parameters do not affect the query. Response: `{ clients: [...], total, page, pageSize: 10 }`. Pages beyond the last page return an empty array; the UI returns to the last available page if records disappear. Changing search, status or ordering resets the UI to page 1. Superseded responses are ignored. Loading, successful results, no accounts, no matches and retryable errors have separate states.

## Related records API

All endpoints below require the same `clients:read` permission and valid bearer session. Admin and Superadmin have access; Staff and User receive 403. Unknown, deleted or non-USER client IDs return 404. IDs must contain 1-80 ASCII letters, digits, hyphens or underscores; malformed IDs return 400. Related lists accept `page` using the same bounds as the directory, reject repeated/structured pagination values, and use 10 records per page, newest first with an ID tie-breaker. Unknown query parameters are ignored. Out-of-range pages return empty arrays. Reads validate the parent and query within one repeatable-read transaction. None expose credentials or records owned by a different client.

| Endpoint                                       | Response                                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `GET /api/clients/:id`                         | `{ client, serviceRequestCount, projectCount }` with the six safe account fields above |
| `GET /api/clients/:id/service-requests?page=1` | `{ serviceRequests, total, page, pageSize: 10 }`                                       |
| `GET /api/clients/:id/projects?page=1`         | `{ projects, total, page, pageSize: 10 }`                                              |

Requests expose `id`, `title`, `status`, `createdAt` and `service: { id, name }`. Projects expose `id`, `name`, `status`, nullable `startDate` and `createdAt`. Descriptions are stored for future request/project workflows but are excluded from this compact read API. Related-record endpoints remain read-only.

## Database relationships

`ServiceRequest.clientId` and `Project.clientId` reference `User.id`. `ServiceRequest.serviceId` references `Service.id`. One client can have many service requests and projects, and one service can have many requests. Projects do not require a request. Foreign keys preserve referential integrity and prevent deleting a referenced client or service. The existing account API returns 409 when deletion would remove a client with related records; Client permanent deletion also returns 409 for linked records. Deactivation and archival retain the records.

| Model            | Fields                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `ServiceRequest` | `id` (generated CUID), `clientId`, `serviceId`, `title`, nullable `description`, `status` (default `PENDING`), `createdAt`, `updatedAt`         |
| `Project`        | `id` (generated CUID), `clientId`, `name`, nullable `description`, `status` (default `PLANNED`), nullable `startDate`, `createdAt`, `updatedAt` |

Request statuses: `PENDING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`. Project statuses: `PLANNED`, `IN_PROGRESS`, `ON_HOLD`, `COMPLETED`, `CANCELLED`. The UI displays readable status names. Both models have an index on `(clientId, createdAt, id)`; requests also index `serviceId`.

The migration adds two enums, two tables, indexes and foreign keys without changing existing rows. Deploy it before starting the regenerated API. Prisma generates CUIDs and manages `updatedAt`; direct SQL inserts must supply IDs and `updatedAt` explicitly. No sample rows are inserted into the configured database. New tables initially show genuine empty states until records are created through the corresponding future business workflows or imported with valid foreign keys. Creating and managing requests/projects is outside the Client Management scope.

## Verification

2026-11-15: [Phase 4B.4B.3A](client-management-actor-attribution.md) adds transaction-local actor attribution to Client creation, profile updates and archival. It preserves existing authorization, validation, fixed `USER` creation and response contracts; personal profile values and credentials are excluded from history.

`apps/api/tests/client-integration.test.ts` uses a temporary PGlite database to exercise authentication, read permissions, safe field projection, filtering, sorting, pagination, related-record ownership, input validation, Admin/Superadmin creation, duplicate emails and mutation restrictions. `apps/api/tests/features/auth/client-create-permission.test.ts` additionally checks creation permission separation, including an isolated read-only catalog against real endpoints. Browser permission coverage is in `apps/web/e2e/client-create-permission.spec.ts`; existing Client specs check directory controls, related tabs, states, focus and role restrictions. No production database is seeded or modified by these tests.

## Client account changes

Edit Client opens in a side panel. Superadmins can reset the client's password from that panel. New clients start active in the directory UI. Activate and deactivate are row actions.

- `POST /api/clients` creates a USER account from fullName (2–100 characters), normalized email, contactNumber (7–20 characters, digits/spaces/hyphens with an optional leading +), isActive and an initial password (at least 12 characters, up to 1024 UTF-8 bytes). Passwords use the existing scrypt hashing implementation.
- `PATCH /api/clients/:id` edits client details. `PATCH /api/clients/:id/status` changes sign-in access and revokes sessions on deactivation. Both use the Client Management edit grant.
- `DELETE /api/clients/:id` moves an inactive account to Archive. `POST /api/clients/:id/restore` returns an archived account to the directory as inactive. `DELETE /api/clients/:id/permanent` permanently deletes an archived account when its related records allow it. Restore uses the edit grant. Archive and permanent deletion use the delete grant.

Client creation requires an active authenticated account with both `clients:read` and `clients:create`; the fixed mappings grant both to Admin and Superadmin only. The UI shows Create and mounts its dialog only with `clients:create`; read-only access does not grant creation. Superadmins can manage client accounts. Admins need explicit Client Management edit or delete grants for the corresponding actions. Missing/deleted/non-client targets return 404. Duplicate emails (case-insensitive across all accounts, including retired accounts) return 409. Validation errors return 400. Serializable transactions protect creation; responses never expose credentials and new accounts always receive `USER`, regardless of submitted role. No database migration is needed. See [Phase 4B.3](client-creation-permission-separation.md).
