# Department domain inventory

Two core pages, one embedded team and member drawer, 15 Express method/path combinations. These 20 feature groups classify the department surface and immediate dependencies. The canonical sources are apps/web/src/features/departments, apps/api/src/features/departments, apps/api/src/app.ts and apps/api/prisma/schema.prisma.

| ID  | Classification         | Surface and contract                                                                                                                  | DPT                 |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 01  | Core                   | /departments directory, search by code/name, sort counts, compact selector and local pagination                                       | 005–006             |
| 02  | Core                   | Create with name, code, color, description and optional Head                                                                          | 001–003             |
| 03  | Core                   | Edit, palette, expectedUpdatedAt and conflict handling                                                                                | 004,006             |
| 04  | Core                   | Confirmed deletion and relationship cleanup                                                                                           | 007–008             |
| 05  | Core                   | Head picker for new or existing department, appointment and replacement                                                               | 009,011–013         |
| 06  | Core                   | Head removal, reserved titles and synchronization                                                                                     | 010                 |
| 07  | Core                   | Member detail, tabs, search, loading and retry                                                                                        | 017                 |
| 08  | Core                   | Employee options, pagination, stale suppression and assignment                                                                        | 014–019             |
| 09  | Core                   | Position and team changes, No team, member removal                                                                                    | 020–022             |
| 10  | Core                   | Team creation, metadata, Lead, membership and deletion                                                                                | 023–026             |
| 11  | Core                   | Multi-ID assignment and sequential selected team removals                                                                             | 014,016,025,051     |
| 12  | Core                   | /departments/overview leadership, gaps, ranked table, employee shares, dates, retry and management link                               | 034–038,052–053     |
| 13  | Core                   | Authenticated projections, page grants, write attribution and observational reads                                                     | 027–033             |
| 14  | Direct Dependency      | Employee placement, account state, leave handoff, return and transfer                                                                 | 009–012,021         |
| 15  | Direct Dependency      | Service mappings, pending request and accepted ownership, conversations                                                               | 008,040             |
| 16  | Direct Dependency      | Project directory, /project-management/departments/[departmentId]/projects, accepted request and staffing                             | 041–042             |
| 17  | Direct Dependency      | /staff-workload and /module/service-operations/workload, capacity and project access                                                  | 043–045             |
| 18  | Supporting Integration | Attendance review resets, approved leave, project activity and protected history                                                      | 021,041–043         |
| 19  | Supporting Integration | Next rewrite, settings, session refresh boundaries, monitoring and lab tooling                                                        | 031,033,046–050     |
| 20  | Out of Scope           | Independent Employee Management, private messaging investigation, payroll, billing and unrelated administration. Linked fixtures only | No separate verdict |

The current Department model has no active flag. There is no dedicated activation endpoint, multi-department employee membership, concurrent multi-team placement, standalone team page, atomic bulk team removal endpoint or general department audit viewer in this router. The overview consumes one list. Search and pagination belong to management and project views. Account activation and service publication are separate lifecycles.

## Express inventory

All paths below follow /api/departments in departments.controller.ts. The assignment, team and delete history helpers are distinct from route admission.

| Method | Suffix                                      | Guard after authentication                                    |
| ------ | ------------------------------------------- | ------------------------------------------------------------- |
| GET    | /                                           | departments:read, projected by actor                          |
| GET    | /:id                                        | read and details                                              |
| GET    | /eligible-heads                             | create for new=true, otherwise manage                         |
| GET    | /employee-options                           | manage                                                        |
| POST   | /                                           | create page and create permission                             |
| PUT    | /:id                                        | edit and manage                                               |
| DELETE | /:id                                        | delete and delete                                             |
| POST   | /:id/members                                | edit and manage                                               |
| PATCH  | /:id/members/:memberId                      | edit and manage                                               |
| DELETE | /:id/members/:memberId                      | delete and delete                                             |
| POST   | /:id/teams                                  | edit and manage                                               |
| PUT    | /:id/teams/:teamId                          | edit and manage                                               |
| DELETE | /:id/teams/:teamId                          | delete and delete                                             |
| GET    | /project-management-directory               | modules access all, organization read all and department read |
| GET    | /project-management-directory/:departmentId | same three global checks                                      |

Adjacent API families include /api/employees/:id, /api/services, /api/client/service-requests, /api/request-inbox, /api/workload and /api/project-workspace. These are dependency paths, excluded from the 15-route denominator.
