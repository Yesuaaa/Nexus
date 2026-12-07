# File structure

Converyn is a pnpm workspace. Next.js serves the web app and proxies same-origin `/api` requests to Express. Express owns business authorization and database access. The Kotlin app shares code across Android and iOS.

| Path                                                 | Use it for                                     |
| ---------------------------------------------------- | ---------------------------------------------- |
| `apps/web/src/app/`                                  | Next.js routes and layouts                     |
| `apps/web/src/features/<feature>/`                   | Business screens, forms, API clients and state |
| `apps/web/src/components/`                           | Shared UI primitives and the portal shell      |
| `apps/api/src/features/<feature>/`                   | API controllers, services and persistence      |
| `apps/api/src/lib/db.ts` and `apps/api/prisma/`      | Prisma access, schema, migrations and seeds    |
| `apps/mobile/shared/src/commonMain/`                 | Cross-platform Kotlin and Compose code         |
| `apps/api/tests/`, `apps/web/test/`, `apps/web/e2e/` | API, web unit and Playwright tests             |
| `scripts/tests/`                                     | Workspace test runners                         |
| `.github/workflows/`                                 | CI and hosted release workflow                 |

## Where new code belongs

- Keep route entries small. Use Server Components for route and layout composition and `"use client"` at interactive entry points.
- Put feature UI in `pages/` or `components/`, API calls in `api/`, hooks in `hooks/`, contexts in `providers/`, and feature types and validation in `model/`. Add `content/` and `styles/` when needed.
- Reuse the shared portal shell and authenticated API client. The browser stores bearer tokens in `sessionStorage`. The API checks permissions and record ownership.
- Keep API controllers focused on HTTP orchestration. Services enforce business rules, and repositories handle persistence. Use a Prisma transaction for dependent writes.
- Put platform-specific Kotlin code in the appropriate `androidMain/` or `iosMain/` source set.

See the [documentation index](README.md) for deployment, database, access, and testing guides.
