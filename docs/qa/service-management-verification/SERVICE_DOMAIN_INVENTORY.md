# Service domain inventory

48 functional groups, 48 route patterns and 188 mounted HTTP method/path pairs. Core means service functionality, Direct means a required dependency and Support means a supporting integration. These are source counts. A mounted route alone earns no test credit. Names in the API column resolve under apps/api/src/features. Each route row gives the exact source for the web entry point. Shared pages count once per address, including the legacy redirect. Billing uses one catch-all page with separately registered business destinations.

| ID  | Class   | Function                                       | API feature              | Boundary                                                                         |
| --- | ------- | ---------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------- |
| F01 | Core    | Catalog creation and edit                      | services                 | Service.name unique, description and linked departments required                 |
| F02 | Core    | Category selection and discovery               | public-services          | Service.iconKey allowlist, no separate category CRUD                             |
| F03 | Core    | Pricing and currencies                         | services                 | PricingTemplate and ServicePackage, fixed, starting, hourly, recurring or custom |
| F04 | Core    | Package ordering and recommendation            | services                 | ServicePackage flags, omission on edit retains packages                          |
| F05 | Core    | Requirements, benefits and consultation flags  | services                 | Service.clientRequirements and workflow controls                                 |
| F06 | Core    | Service artwork                                | services                 | Image normalization, local test storage and public asset display                 |
| F07 | Core    | Availability and withdrawal                    | services                 | isActive and active Head eligibility are separate checks                         |
| F08 | Core    | Reference-safe deletion                        | services                 | Inactive unreferenced deletion, no independent archive state identified          |
| F09 | Core    | Management overview                            | services                 | Privileged catalog projection and computed summaries                             |
| F10 | Core    | Public directory and canonical detail          | public-services          | Active catalog, private price suppression, slug and ID resolution                |
| F11 | Core    | Guest intake                                   | public-services          | ServiceInquiry, sender limits, retry fingerprint and consent                     |
| F12 | Core    | Inquiry review                                 | public-services          | Versioned management decision, independent of a booking                          |
| F13 | Core    | Signed-in catalog and specialists              | client-services          | Service, package and eligible Employee identity                                  |
| F14 | Core    | Request creation and replay                    | service-requests         | Client-scoped submissionKey, package snapshot and reference                      |
| F15 | Core    | Booked services                                | service-requests         | Owner list, detail, filters and page windows                                     |
| F16 | Core    | Request history and cancellation               | client-services          | Owner status summaries, conditional update and payment checks                    |
| F17 | Core    | Department routing and inbox                   | request-inbox            | Linked Heads then accepting department                                           |
| F18 | Core    | Department overview                            | request-inbox            | Scoped grouping, totals and recent requests                                      |
| F19 | Core    | Acceptance and conversation binding            | request-inbox            | RequestWorkflow, RequestConversation and event history                           |
| F20 | Core    | Decline and eligible deletion                  | request-inbox            | CLOSED or CANCELLED and no dependent business record                             |
| F21 | Core    | Organization request inspection                | request-inbox            | Administrative projection without operational authority                          |
| F22 | Core    | Consultation scheduling                        | request-workflow         | Reschedule decision, cancellation and appointment conflicts                      |
| F23 | Core    | Requirement exchange                           | request-workflow         | Request, submit, review, resubmit and private file access                        |
| F24 | Core    | Quotation and approvals                        | request-workflow         | Fixed or custom terms, assigned approver, return and client response             |
| F25 | Core    | Agreement handling                             | request-workflow         | Acceptance and legacy attach, sign and review states                             |
| F26 | Core    | Staffing and activation                        | request-workflow         | Employee, accepted department, project and approval gates                        |
| F27 | Core    | Hold, resume, cancellation and notes           | request-workflow         | State-dependent action history and authority                                     |
| F28 | Core    | Service operation logs                         | service-operation-logs   | Transactional success, scoped incidents and privileged viewer                    |
| F29 | Direct  | Department membership and leadership           | departments              | Eligible Heads, staff membership, teams and service mappings                     |
| F30 | Direct  | Capacity and availability                      | workload                 | Monday UTC, manual time off and applicable leave                                 |
| F31 | Direct  | Allocation and reassignment                    | workload                 | ProjectStaff identity and allocation window                                      |
| F32 | Direct  | Organization workload inspection               | workload                 | Read-only planning, separate from Head edits                                     |
| F33 | Direct  | Commencement and balance settlement            | billing                  | WorkflowPayment, invoice credit, receipt, refund and currency                    |
| F34 | Direct  | Approval queue and billing history             | request-workflow         | Approver tasks, client invoices and payment evidence                             |
| F35 | Direct  | Workspace creation and plan                    | project-workspace        | Approved booking, project group, template and tasks                              |
| F36 | Direct  | Team and milestone progress                    | project-workspace        | Assignments, lead, task and milestone updates                                    |
| F37 | Direct  | Delivery, revision and review                  | projects                 | ProjectMilestone, client review, file gate and change requests                   |
| F38 | Direct  | Completion and cancellation                    | project-workspace        | Settlement and delivery checks propagate request state                           |
| F39 | Direct  | Client project reporting                       | projects                 | Client-owned projects, progress, detail and brief                                |
| F40 | Direct  | Organization reporting                         | admin-project-management | Department directory, projects and overview                                      |
| F41 | Support | Transactional notifications                    | request-workflow         | WorkflowEvent, WorkflowNotification and outstanding actions                      |
| F42 | Support | Request conversation and meetings              | request-conversations    | Current Head and client thread, archive and reopen                               |
| F43 | Support | Project conversation and handoff               | project-conversations    | Assigned participants, deliverables and consultations                            |
| F44 | Support | Calendar and schedule collisions               | projects                 | Client and Head time conflicts                                                   |
| F45 | Support | Financial projections                          | billing                  | Booking-linked invoices, collections, receivables and project reporting          |
| F46 | Support | Project audit                                  | project-management-logs  | Workspace mutation and incident reporting                                        |
| F47 | Support | Authentication handoff and workspace admission | auth                     | Service context, session and module route policy                                 |
| F48 | Support | Mobile booking client                          | client-services          | Kotlin repositories consume shared contracts, native UI outside browser coverage |

## Current routes against both inventories

| Registry | Path                                                           | Class   | Entry point                                                                               | Imports or scope                                   |
| -------- | -------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------- |
| PG-027   | /login                                                         | Support | apps/web/src/app/(auth)/login/page.tsx                                                    | AuthPage,parseInquiryService                       |
| PG-056   | /register                                                      | Support | apps/web/src/app/(auth)/register/page.tsx                                                 | AuthPage,parseInquiryService                       |
| PG-016   | /billing-logs                                                  | Direct  | apps/web/src/app/(portal)/billing-logs/page.tsx                                           | useWorkflowFilePreview,paymentRefundLabel,Suspense |
| PG-017   | /booked-services                                               | Core    | apps/web/src/app/(portal)/booked-services/page.tsx                                        | BookedServicesPage                                 |
| PG-018   | /calendar                                                      | Support | apps/web/src/app/(portal)/calendar/page.tsx                                               | CalendarPage                                       |
| PG-020   | /dashboard                                                     | Support | apps/web/src/app/(portal)/dashboard/page.tsx                                              | DashboardPage,previewStates                        |
| PG-022   | /departments/overview                                          | Direct  | apps/web/src/app/(portal)/departments/overview/page.tsx                                   | DepartmentOverviewPage                             |
| PG-021   | /departments                                                   | Direct  | apps/web/src/app/(portal)/departments/page.tsx                                            | DepartmentManagementPage                           |
| PG-029   | /messages/oversight                                            | Support | apps/web/src/app/(portal)/messages/oversight/page.tsx                                     | AdministrativeConversationsPage                    |
| PG-028   | /messages                                                      | Support | apps/web/src/app/(portal)/messages/page.tsx                                               | MessagesPage                                       |
| PG-042   | /module/project-management/logs                                | Direct  | apps/web/src/app/(portal)/module/project-management/logs/page.tsx                         | ProjectLogsPage                                    |
| added    | /module/project-management/workload/overview                   | Direct  | apps/web/src/app/(portal)/module/project-management/workload/overview/page.tsx            | WorkloadPage                                       |
| added    | /module/project-management/workload                            | Direct  | apps/web/src/app/(portal)/module/project-management/workload/page.tsx                     | WorkloadPage                                       |
| PG-043   | /module/service-operations/logs                                | Core    | apps/web/src/app/(portal)/module/service-operations/logs/page.tsx                         | ServiceLogsPage                                    |
| PG-044   | /module/service-operations/workload                            | Direct  | apps/web/src/app/(portal)/module/service-operations/workload/page.tsx                     | redirect                                           |
| PG-048   | /project-management/departments/[departmentId]/projects        | Direct  | apps/web/src/app/(portal)/project-management/departments/[departmentId]/projects/page.tsx | WorkspaceDirectoryPage                             |
| PG-049   | /project-management/overview                                   | Direct  | apps/web/src/app/(portal)/project-management/overview/page.tsx                            | ProjectManagementOverviewPage                      |
| PG-047   | /project-management                                            | Direct  | apps/web/src/app/(portal)/project-management/page.tsx                                     | ProjectManagementDepartmentsPage                   |
| PG-054   | /project-workspace/[id]                                        | Direct  | apps/web/src/app/(portal)/project-workspace/[id]/page.tsx                                 | WorkspaceDetailPage                                |
| added    | /project-workspace/new                                         | Direct  | apps/web/src/app/(portal)/project-workspace/new/page.tsx                                  | redirect                                           |
| PG-055   | /project-workspace/overview                                    | Direct  | apps/web/src/app/(portal)/project-workspace/overview/page.tsx                             | ProjectWorkspaceOverviewPage                       |
| PG-053   | /project-workspace                                             | Direct  | apps/web/src/app/(portal)/project-workspace/page.tsx                                      | ProjectWorkspacePage                               |
| PG-052   | /projects/[id]/deliverables/[milestoneId]                      | Direct  | apps/web/src/app/(portal)/projects/[id]/deliverables/[milestoneId]/page.tsx               | ClientDeliverablePage                              |
| PG-051   | /projects/[id]                                                 | Direct  | apps/web/src/app/(portal)/projects/[id]/page.tsx                                          | ProjectAccessPage                                  |
| PG-050   | /projects                                                      | Direct  | apps/web/src/app/(portal)/projects/page.tsx                                               | ClientProjectsPage                                 |
| PG-058   | /request-inbox/overview                                        | Core    | apps/web/src/app/(portal)/request-inbox/overview/page.tsx                                 | RequestInboxOverviewPage                           |
| PG-057   | /request-inbox                                                 | Core    | apps/web/src/app/(portal)/request-inbox/page.tsx                                          | RequestInboxPage                                   |
| PG-094   | /service-inquiries                                             | Core    | apps/web/src/app/(portal)/service-inquiries/page.tsx                                      | ServiceInquiriesPage                               |
| PG-059   | /service-requests                                              | Core    | apps/web/src/app/(portal)/service-requests/page.tsx                                       | ClientServiceRequestsPage                          |
| PG-061   | /services/overview                                             | Core    | apps/web/src/app/(portal)/services/overview/page.tsx                                      | ServiceOverviewPage                                |
| PG-060   | /services                                                      | Core    | apps/web/src/app/(portal)/services/page.tsx                                               | ServicesPage,parseInquiryService                   |
| added    | /staff-workload/overview                                       | Direct  | apps/web/src/app/(portal)/staff-workload/overview/page.tsx                                | WorkloadPage                                       |
| PG-063   | /staff-workload                                                | Direct  | apps/web/src/app/(portal)/staff-workload/page.tsx                                         | WorkloadPage                                       |
| added    | /workflow-approvals                                            | Core    | apps/web/src/app/(portal)/workflow-approvals/page.tsx                                     | WorkflowApprovalsPage                              |
| PG-087   | /explore/services/[id]/inquire                                 | Core    | apps/web/src/app/explore/services/[id]/inquire/page.tsx                                   | headers,notFound,readPublicService                 |
| PG-086   | /explore/services/[id]                                         | Core    | apps/web/src/app/explore/services/[id]/page.tsx                                           | headers,notFound,LandingContact                    |
| PG-085   | /explore/services                                              | Core    | apps/web/src/app/explore/services/page.tsx                                                | LandingContact,PublicServicesPage                  |
| PG-001   | /                                                              | Support | apps/web/src/app/page.tsx                                                                 | LandingPage,listPublicProjects                     |
| added    | /payments/mobile-return                                        | Support | apps/web/src/app/payments/mobile-return/page.tsx                                          | Suspense,useSearchParams,buildMobilePaymentReturn  |
| PG-065   | /billing-finance/management/invoices                           | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |
| PG-066   | /billing-finance/management/payments                           | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |
| PG-067   | /billing-finance/management/recurring-billing                  | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |
| PG-069   | /billing-finance/overview                                      | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |
| PG-071   | /billing-finance/reports/collections                           | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |
| PG-072   | /billing-finance/reports/collections/records                   | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |
| PG-077   | /billing-finance/reports/receivables                           | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |
| PG-078   | /billing-finance/reports/receivables/records                   | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |
| PG-080   | /billing-finance/reports/revenue/project-financial-performance | Support | apps/web/src/app/(portal)/billing-finance/[...path]/page.tsx                              | Booking attribution only                           |

PG-044 now redirects to Project Management. PG-063 remains a Head view. Added means absent from the historical expanded registry. PG-028 is included solely for the service conversation dependency. Its datasource and remediation are excluded. General HR, account administration, internal direct messaging, unrelated showcases, payroll, general settings and unrelated financial reports are outside scope. The mobile repository and web callback are integration surfaces, separate from native app execution.

## Express mounts

Source is apps/api/src/app.ts plus each referenced registration. Count explicitly registered methods, including both submission aliases. Exclude middleware, static /api/service-images, generated OPTIONS/HEAD, general authentication and unrelated report kinds. The 27 workflow commands share one actions endpoint. No provider callbacks were sent.

| Method | Pattern                                                                                                         | Class   | Registration                                                                              |
| ------ | --------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------- |
| GET    | /api/administrative-conversations                                                                               | Support | apps/api/src/features/request-conversations/administrative-conversations.controller.ts:41 |
| GET    | /api/administrative-conversations/:kind/:id                                                                     | Support | apps/api/src/features/request-conversations/administrative-conversations.controller.ts:66 |
| GET    | /api/administrative-projects                                                                                    | Direct  | apps/api/src/features/projects/administrative-projects.ts:192                             |
| GET    | /api/administrative-projects/:id                                                                                | Direct  | apps/api/src/features/projects/administrative-projects.ts:250                             |
| PATCH  | /api/administrative-projects/:id/workspace-name                                                                 | Direct  | apps/api/src/features/projects/administrative-projects.ts:266                             |
| GET    | /api/administrative-requests                                                                                    | Core    | apps/api/src/features/request-inbox/administrative-requests.ts:91                         |
| GET    | /api/administrative-requests/:id                                                                                | Core    | apps/api/src/features/request-inbox/administrative-requests.ts:159                        |
| GET    | /api/administrative-workload                                                                                    | Direct  | apps/api/src/features/workload/administrative-workload.controller.ts:29                   |
| GET    | /api/billing/invoice-clients                                                                                    | Support | apps/api/src/features/billing/billing.controller.ts:1075                                  |
| GET    | /api/billing/invoices                                                                                           | Support | apps/api/src/features/billing/billing.controller.ts:1095                                  |
| POST   | /api/billing/invoices                                                                                           | Support | apps/api/src/features/billing/billing.controller.ts:1355                                  |
| PATCH  | /api/billing/invoices/:id                                                                                       | Support | apps/api/src/features/billing/billing.controller.ts:1371                                  |
| POST   | /api/billing/invoices/:id/cancel                                                                                | Support | apps/api/src/features/billing/billing.controller.ts:1439                                  |
| POST   | /api/billing/invoices/:id/checkouts/:checkoutId/apply                                                           | Support | apps/api/src/features/billing/billing.controller.ts:1424                                  |
| GET    | /api/billing/invoices/:id/collection-schedule                                                                   | Support | apps/api/src/features/billing/billing.controller.ts:1292                                  |
| PATCH  | /api/billing/invoices/:id/collection-schedule                                                                   | Support | apps/api/src/features/billing/billing.controller.ts:1305                                  |
| POST   | /api/billing/invoices/:id/commencement                                                                          | Support | apps/api/src/features/billing/billing.controller.ts:1406                                  |
| GET    | /api/billing/invoices/:id/commencement                                                                          | Support | apps/api/src/features/billing/billing.controller.ts:1417                                  |
| GET    | /api/billing/invoices/:id/delivery                                                                              | Support | apps/api/src/features/billing/billing.controller.ts:1325                                  |
| POST   | /api/billing/invoices/:id/delivery                                                                              | Support | apps/api/src/features/billing/billing.controller.ts:1333                                  |
| POST   | /api/billing/invoices/:id/issue                                                                                 | Support | apps/api/src/features/billing/billing.controller.ts:1451                                  |
| GET    | /api/billing/invoices/:id/payment-evidence                                                                      | Support | apps/api/src/features/billing/billing.controller.ts:138–189                               |
| GET    | /api/billing/invoices/:id/payment-evidence/acknowledgment                                                       | Support | apps/api/src/features/billing/billing.controller.ts:138–189                               |
| GET    | /api/billing/invoices/:id/payment-evidence/file                                                                 | Support | apps/api/src/features/billing/billing.controller.ts:138–189                               |
| POST   | /api/billing/invoices/:id/payments                                                                              | Support | apps/api/src/features/billing/billing.controller.ts:1389                                  |
| GET    | /api/billing/invoices/:id/pdf                                                                                   | Support | apps/api/src/features/billing/billing.controller.ts:1346                                  |
| GET    | /api/billing/invoices/:invoiceId/payments/:paymentId/acknowledgment                                             | Support | apps/api/src/features/billing/billing.controller.ts:138–189                               |
| GET    | /api/billing/overview                                                                                           | Support | apps/api/src/features/billing/billing.controller.ts:382                                   |
| GET    | /api/billing/overview/export                                                                                    | Support | apps/api/src/features/billing/billing.controller.ts:387                                   |
| GET    | /api/billing/payments                                                                                           | Support | apps/api/src/features/billing/billing.controller.ts:334                                   |
| GET    | /api/billing/payments/:id/evidence                                                                              | Support | apps/api/src/features/billing/billing.controller.ts:138–189                               |
| GET    | /api/billing/payments/:id/evidence/acknowledgment                                                               | Support | apps/api/src/features/billing/billing.controller.ts:138–189                               |
| GET    | /api/billing/payments/:id/evidence/file                                                                         | Support | apps/api/src/features/billing/billing.controller.ts:138–189                               |
| GET    | /api/billing/payments/:paymentId/invoice-acknowledgment                                                         | Support | apps/api/src/features/billing/billing.controller.ts:138–189                               |
| GET    | /api/billing/payments/reconciliation                                                                            | Support | apps/api/src/features/billing/billing.controller.ts:203                                   |
| GET    | /api/billing/payments/summary                                                                                   | Support | apps/api/src/features/billing/billing.controller.ts:370                                   |
| GET    | /api/billing/recurring                                                                                          | Support | apps/api/src/features/billing/billing.controller.ts:215                                   |
| POST   | /api/billing/recurring                                                                                          | Support | apps/api/src/features/billing/billing.controller.ts:245                                   |
| PATCH  | /api/billing/recurring/:id                                                                                      | Support | apps/api/src/features/billing/billing.controller.ts:253                                   |
| POST   | /api/billing/recurring/:id/:action                                                                              | Support | apps/api/src/features/billing/billing.controller.ts:261                                   |
| GET    | /api/billing/recurring/:id/cycles                                                                               | Support | apps/api/src/features/billing/billing.controller.ts:237                                   |
| GET    | /api/billing/reports/:kind                                                                                      | Support | apps/api/src/features/billing/billing.controller.ts:834                                   |
| GET    | /api/billing/reports/:kind/dashboard                                                                            | Support | apps/api/src/features/billing/billing.controller.ts:809                                   |
| GET    | /api/billing/reports/:kind/export                                                                               | Support | apps/api/src/features/billing/billing.controller.ts:817                                   |
| GET    | /api/billing/requests                                                                                           | Support | apps/api/src/features/billing/billing.controller.ts:284                                   |
| POST   | /api/client/service-requests                                                                                    | Core    | apps/api/src/features/client-services/client-services.controller.ts:106                   |
| GET    | /api/client/service-requests                                                                                    | Core    | apps/api/src/features/client-services/client-services.controller.ts:112                   |
| POST   | /api/client/service-requests/:id/cancel                                                                         | Core    | apps/api/src/features/client-services/client-services.controller.ts:18                    |
| GET    | /api/client/services                                                                                            | Core    | apps/api/src/features/client-services/client-services.controller.ts:84                    |
| GET    | /api/client/services/:id                                                                                        | Core    | apps/api/src/features/client-services/client-services.controller.ts:89                    |
| GET    | /api/client/services/:id/specialists                                                                            | Core    | apps/api/src/features/client-services/client-services.controller.ts:96                    |
| GET    | /api/departments                                                                                                | Direct  | apps/api/src/features/departments/departments.controller.ts:43                            |
| POST   | /api/departments                                                                                                | Direct  | apps/api/src/features/departments/departments.controller.ts:86                            |
| GET    | /api/departments/:id                                                                                            | Direct  | apps/api/src/features/departments/departments.controller.ts:72                            |
| PUT    | /api/departments/:id                                                                                            | Direct  | apps/api/src/features/departments/departments.controller.ts:103                           |
| DELETE | /api/departments/:id                                                                                            | Direct  | apps/api/src/features/departments/departments.controller.ts:151                           |
| POST   | /api/departments/:id/members                                                                                    | Direct  | apps/api/src/features/departments/departments.controller.ts:119                           |
| DELETE | /api/departments/:id/members/:memberId                                                                          | Direct  | apps/api/src/features/departments/departments.controller.ts:135                           |
| PATCH  | /api/departments/:id/members/:memberId                                                                          | Direct  | apps/api/src/features/departments/departments.controller.ts:217                           |
| POST   | /api/departments/:id/teams                                                                                      | Direct  | apps/api/src/features/departments/departments.controller.ts:166                           |
| PUT    | /api/departments/:id/teams/:teamId                                                                              | Direct  | apps/api/src/features/departments/departments.controller.ts:184                           |
| DELETE | /api/departments/:id/teams/:teamId                                                                              | Direct  | apps/api/src/features/departments/departments.controller.ts:201                           |
| GET    | /api/departments/eligible-heads                                                                                 | Direct  | apps/api/src/features/departments/departments.controller.ts:52                            |
| GET    | /api/departments/employee-options                                                                               | Direct  | apps/api/src/features/departments/departments.controller.ts:63                            |
| GET    | /api/departments/project-management-directory                                                                   | Direct  | apps/api/src/features/departments/departments.controller.ts:18                            |
| GET    | /api/departments/project-management-directory/:departmentId                                                     | Direct  | apps/api/src/features/departments/departments.controller.ts:28                            |
| GET    | /api/project-conversations                                                                                      | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:70        |
| GET    | /api/project-conversations/:id                                                                                  | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:79        |
| POST   | /api/project-conversations/:id/attachments                                                                      | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:146       |
| POST   | /api/project-conversations/:id/balance-payment                                                                  | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:97        |
| POST   | /api/project-conversations/:id/balance-reminder                                                                 | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:109       |
| GET    | /api/project-conversations/:id/events                                                                           | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:57        |
| POST   | /api/project-conversations/:id/meetings                                                                         | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:176       |
| PATCH  | /api/project-conversations/:id/meetings/:meetingId                                                              | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:184       |
| POST   | /api/project-conversations/:id/messages                                                                         | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:124       |
| GET    | /api/project-conversations/:id/messages/:messageId/attachment                                                   | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:158       |
| PATCH  | /api/project-conversations/:id/read                                                                             | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:88        |
| POST   | /api/project-conversations/:id/typing                                                                           | Support | apps/api/src/features/project-conversations/project-conversations.controller.ts:49        |
| GET    | /api/project-management-logs                                                                                    | Support | apps/api/src/features/project-management-logs/controller.ts:74                            |
| GET    | /api/project-management/overview                                                                                | Direct  | apps/api/src/features/admin-project-management/project-management.controller.ts:9         |
| GET    | /api/project-workspace                                                                                          | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:90                |
| POST   | /api/project-workspace                                                                                          | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:177               |
| GET    | /api/project-workspace/:id                                                                                      | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:188               |
| PATCH  | /api/project-workspace/:id                                                                                      | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:194               |
| POST   | /api/project-workspace/:id/cancel                                                                               | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:204               |
| POST   | /api/project-workspace/:id/columns                                                                              | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:257               |
| PATCH  | /api/project-workspace/:id/columns/:columnId                                                                    | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:268               |
| DELETE | /api/project-workspace/:id/columns/:columnId                                                                    | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:282               |
| POST   | /api/project-workspace/:id/projects/:projectId/deliverables                                                     | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:434               |
| PATCH  | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId                                      | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:341               |
| POST   | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId/approve                              | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:388               |
| POST   | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId/attachment                           | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:356               |
| DELETE | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId/attachment                           | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:374               |
| GET    | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId/attachment                           | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:585               |
| POST   | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId/escalate                             | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:420               |
| POST   | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId/reject                               | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:403               |
| POST   | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId/send                                 | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:451               |
| GET    | /api/project-workspace/:id/projects/:projectId/deliverables/:deliverableId/submissions/:submissionId/attachment | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:571               |
| POST   | /api/project-workspace/:id/projects/:projectId/notes                                                            | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:466               |
| POST   | /api/project-workspace/:id/projects/:projectId/notes/:noteId/revisions                                          | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:483               |
| POST   | /api/project-workspace/:id/projects/:projectId/notes/:noteId/revisions/:revisionId/escalate                     | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:518               |
| PATCH  | /api/project-workspace/:id/projects/:projectId/notes/:noteId/revisions/:revisionId/review                       | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:501               |
| POST   | /api/project-workspace/:id/projects/:projectId/notes/:noteId/revisions/:revisionId/unpublish                    | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:533               |
| PUT    | /api/project-workspace/:id/projects/:projectId/plan                                                             | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:243               |
| POST   | /api/project-workspace/:id/projects/:projectId/tasks                                                            | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:297               |
| PATCH  | /api/project-workspace/:id/projects/:projectId/tasks/:taskId                                                    | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:311               |
| PUT    | /api/project-workspace/:id/projects/:projectId/team-lead                                                        | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:228               |
| POST   | /api/project-workspace/:id/status                                                                               | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:213               |
| GET    | /api/project-workspace/admin/departments/:departmentId/workspaces/:identity                                     | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:149               |
| GET    | /api/project-workspace/approved-bookings                                                                        | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:173               |
| GET    | /api/project-workspace/directory                                                                                | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:100               |
| GET    | /api/project-workspace/overview                                                                                 | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:165               |
| GET    | /api/project-workspace/templates                                                                                | Direct  | apps/api/src/features/project-workspace/project-workspace.controller.ts:169               |
| GET    | /api/projects                                                                                                   | Direct  | apps/api/src/features/projects/projects.controller.ts:31                                  |
| GET    | /api/projects/:id                                                                                               | Direct  | apps/api/src/features/projects/projects.controller.ts:137                                 |
| PATCH  | /api/projects/:id/brief                                                                                         | Direct  | apps/api/src/features/projects/projects.controller.ts:128                                 |
| POST   | /api/projects/:id/cancellation-requests                                                                         | Direct  | apps/api/src/features/projects/projects.controller.ts:91                                  |
| PATCH  | /api/projects/:id/cancellation-requests/:cancellationRequestId                                                  | Direct  | apps/api/src/features/projects/projects.controller.ts:102                                 |
| POST   | /api/projects/:id/change-requests                                                                               | Direct  | apps/api/src/features/projects/projects.controller.ts:80                                  |
| PATCH  | /api/projects/:id/change-requests/:changeRequestId                                                              | Direct  | apps/api/src/features/projects/projects.controller.ts:115                                 |
| GET    | /api/projects/:id/deliverables/:milestoneId/file                                                                | Direct  | apps/api/src/features/projects/projects.controller.ts:46                                  |
| POST   | /api/projects/:id/deliverables/:milestoneId/review                                                              | Direct  | apps/api/src/features/projects/projects.controller.ts:67                                  |
| PATCH  | /api/projects/:id/milestones/:milestoneId                                                                       | Direct  | apps/api/src/features/projects/projects.controller.ts:142                                 |
| GET    | /api/projects/calendar                                                                                          | Direct  | apps/api/src/features/projects/projects.controller.ts:34                                  |
| GET    | /api/public/services                                                                                            | Core    | apps/api/src/features/public-services/public-services.controller.ts:10                    |
| GET    | /api/public/services/:id                                                                                        | Core    | apps/api/src/features/public-services/public-services.controller.ts:20                    |
| POST   | /api/public/services/:id/inquiries                                                                              | Core    | apps/api/src/features/public-services/public-services.controller.ts:25                    |
| GET    | /api/request-conversations                                                                                      | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:48        |
| GET    | /api/request-conversations/:id                                                                                  | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:59        |
| DELETE | /api/request-conversations/:id                                                                                  | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:118       |
| GET    | /api/request-conversations/:id/events                                                                           | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:211       |
| POST   | /api/request-conversations/:id/meetings                                                                         | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:88        |
| PATCH  | /api/request-conversations/:id/meetings/:meetingId                                                              | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:96        |
| GET    | /api/request-conversations/:id/messages                                                                         | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:126       |
| POST   | /api/request-conversations/:id/messages                                                                         | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:143       |
| PATCH  | /api/request-conversations/:id/messages/:messageId                                                              | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:176       |
| DELETE | /api/request-conversations/:id/messages/:messageId                                                              | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:199       |
| PATCH  | /api/request-conversations/:id/read                                                                             | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:108       |
| POST   | /api/request-conversations/:id/typing                                                                           | Support | apps/api/src/features/request-conversations/request-conversations.controller.ts:40        |
| GET    | /api/request-inbox                                                                                              | Core    | apps/api/src/features/request-inbox/request-inbox.controller.ts:20                        |
| GET    | /api/request-inbox/:id                                                                                          | Core    | apps/api/src/features/request-inbox/request-inbox.controller.ts:30                        |
| DELETE | /api/request-inbox/:id                                                                                          | Core    | apps/api/src/features/request-inbox/request-inbox.controller.ts:54                        |
| POST   | /api/request-inbox/:id/accept                                                                                   | Core    | apps/api/src/features/request-inbox/request-inbox.controller.ts:38                        |
| POST   | /api/request-inbox/:id/decline                                                                                  | Core    | apps/api/src/features/request-inbox/request-inbox.controller.ts:46                        |
| GET    | /api/request-inbox/overview                                                                                     | Core    | apps/api/src/features/request-inbox/request-inbox.controller.ts:26                        |
| GET    | /api/request-workflows/:id                                                                                      | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:303                         |
| POST   | /api/request-workflows/:id/actions                                                                              | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:326                         |
| POST   | /api/request-workflows/:id/files                                                                                | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:339                         |
| GET    | /api/request-workflows/:id/files/:fileId                                                                        | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:352                         |
| POST   | /api/request-workflows/:id/xendit/check                                                                         | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:321                         |
| POST   | /api/request-workflows/:id/xendit/checkout                                                                      | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:308                         |
| GET    | /api/request-workflows/approvals                                                                                | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:298                         |
| GET    | /api/request-workflows/billing                                                                                  | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:121                         |
| GET    | /api/request-workflows/billing/invoices                                                                         | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:128                         |
| POST   | /api/request-workflows/billing/invoices/:id/checkout                                                            | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:226                         |
| GET    | /api/request-workflows/billing/invoices/:id/payment-acknowledgment                                              | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:159                         |
| GET    | /api/request-workflows/billing/invoices/:id/payments/:paymentId/acknowledgment                                  | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:136                         |
| GET    | /api/request-workflows/billing/invoices/:id{/:format}                                                           | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:181                         |
| GET    | /api/request-workflows/notifications                                                                            | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:271                         |
| PATCH  | /api/request-workflows/notifications/:id/read                                                                   | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:287                         |
| PATCH  | /api/request-workflows/notifications/read-all                                                                   | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:281                         |
| GET    | /api/request-workflows/outstanding-actions                                                                      | Core    | apps/api/src/features/request-workflow/workflow.controller.ts:108                         |
| GET    | /api/service-inquiries                                                                                          | Core    | apps/api/src/features/public-services/public-services.controller.ts:44                    |
| PATCH  | /api/service-inquiries/:id                                                                                      | Core    | apps/api/src/features/public-services/public-services.controller.ts:57                    |
| GET    | /api/service-operation-logs                                                                                     | Core    | apps/api/src/features/service-operation-logs/log-controller.ts:46                         |
| GET    | /api/service-requests                                                                                           | Core    | apps/api/src/features/service-requests/service-requests.controller.ts:14                  |
| POST   | /api/service-requests                                                                                           | Core    | apps/api/src/features/service-requests/service-requests.controller.ts:30                  |
| GET    | /api/service-requests/:id                                                                                       | Core    | apps/api/src/features/service-requests/service-requests.controller.ts:22                  |
| GET    | /api/services                                                                                                   | Core    | apps/api/src/features/services/services.controller.ts:18                                  |
| POST   | /api/services                                                                                                   | Core    | apps/api/src/features/services/services.controller.ts:54                                  |
| GET    | /api/services/:id                                                                                               | Core    | apps/api/src/features/services/services.controller.ts:45                                  |
| PUT    | /api/services/:id                                                                                               | Core    | apps/api/src/features/services/services.controller.ts:64                                  |
| DELETE | /api/services/:id                                                                                               | Core    | apps/api/src/features/services/services.controller.ts:90                                  |
| GET    | /api/services/:id/specialists                                                                                   | Core    | apps/api/src/features/services/services.controller.ts:38                                  |
| GET    | /api/services/:id/specialists/:specialistId                                                                     | Core    | apps/api/src/features/services/services.controller.ts:27                                  |
| PATCH  | /api/services/:id/status                                                                                        | Core    | apps/api/src/features/services/services.controller.ts:77                                  |
| GET    | /api/services/available                                                                                         | Core    | apps/api/src/features/services/services.controller.ts:13                                  |
| POST   | /api/webhooks/xendit                                                                                            | Support | apps/api/src/features/request-workflow/workflow.controller.ts:70                          |
| GET    | /api/webhooks/xendit/invoice-return/:id                                                                         | Support | apps/api/src/features/request-workflow/workflow.controller.ts:85                          |
| GET    | /api/webhooks/xendit/return/:id/:result                                                                         | Support | apps/api/src/features/request-workflow/workflow.controller.ts:95                          |
| POST   | /api/webhooks/xendit/test                                                                                       | Support | apps/api/src/features/request-workflow/workflow.controller.ts:58                          |
| GET    | /api/workload                                                                                                   | Direct  | apps/api/src/features/workload/workload.controller.ts:46                                  |
| PUT    | /api/workload/assignment                                                                                        | Direct  | apps/api/src/features/workload/workload.controller.ts:181                                 |
| DELETE | /api/workload/assignment/:id                                                                                    | Direct  | apps/api/src/features/workload/workload.controller.ts:406                                 |
| PUT    | /api/workload/capacity                                                                                          | Direct  | apps/api/src/features/workload/workload.controller.ts:117                                 |
| GET    | /api/billing/reports/project-financial-performance/dashboard                                                    | Support | apps/api/src/features/billing/billing.controller.ts:705–740                               |
| GET    | /api/billing/reports/project-financial-performance/projects/:projectId                                          | Support | apps/api/src/features/billing/billing.controller.ts:705–740                               |
| GET    | /api/billing/reports/project-financial-performance/export                                                       | Support | apps/api/src/features/billing/billing.controller.ts:705–740                               |

## Persistence and command index

Prisma schema models matching the participating families in apps/api/prisma/schema.prisma include ServiceOperationLog, ProjectManagementLog, Department, Service, ServiceBenefit, PricingTemplate, ServicePackage, ServiceRequest, RequestConversation, RequestConversationDeletion, ServiceRequestMessage, Project, ProjectMessage, ProjectMessageAttachment, ProjectConsultation, ProjectConversationRead, ProjectWorkspaceGroup, RequestWorkflow, WorkflowRequirement, WorkflowFile, WorkflowConsultation, WorkflowQuotation, WorkflowApproval, WorkflowAgreement, WorkflowPayment, WorkflowPaymentRefund, Invoice, InvoiceCollectionSchedule, InvoiceDelivery, InvoiceCheckout, InvoiceCheckoutRefund, InvoicePayment, ProjectShowcaseEntry, WorkflowEvent, WorkflowActionReceipt, WorkflowNotification, WorkloadCapacity, ProjectStaff, ProjectMilestone, ProjectDeliverableSubmission, ProjectNote, ProjectNoteRevision, ProjectDeliverableClientReview, ProjectChangeRequest, ServiceInquiry. User and Employee supply actor identities. The mobile sources start at apps/mobile/shared/src/commonMain/kotlin/com/nexus/app/features/booking and features/services.

The workflow.service.ts dispatch cases are REQUEST_CONSULTATION_RESCHEDULE, RESPOND_CONSULTATION_RESCHEDULE, REQUEST_REQUIREMENT, SUBMIT_REQUIREMENT, REVIEW_REQUIREMENT, SCHEDULE_CONSULTATION, COMPLETE_CONSULTATION, CANCEL_CONSULTATION, PREPARE_QUOTATION, FIXED_QUOTATION, CREATE_QUOTATION, APPROVE_QUOTATION, RETURN_QUOTATION, RESPOND_QUOTATION, ATTACH_AGREEMENT, SIGN_AGREEMENT, REVIEW_AGREEMENT, COMPLETE_SANDBOX_PAYMENT, SUBMIT_PAYMENT, VERIFY_PAYMENT, ASSIGN_APPROVERS, STAFF_PROJECT, ACTIVATE_PROJECT, HOLD, RESUME, CANCEL, INTERNAL_NOTE. Legacy commands can have explicit rejection responses.

The following checked-in migration directories reference service entities directly. The offline harness applies schema history in order. This index does not assert hosted deployment.

- 20261025094330_add_departments
- 20261025103031_add_teams_and_position
- 20261026100000_employee_management
- 20261026110000_temporary_department_head_coverage
- 20261026120000_add_services
- 20261026170000_allow_multiple_service_departments
- 20261027100000_client_related_records
- 20261030150000_configurable_service_offerings
- 20261030160000_move_service_images_to_supabase_storage
- 20261030170000_add_department_color
- 20261030180000_add_service_key_benefits
- 20261030190000_add_service_icon
- 20261030200000_service_request_submission
- 20261030210000_client_portal_requirements
- 20261031000000_request_conversations
- 20261031010000_request_workflow
- 20261031120000_client_conversation_reads
- 20261031130000_staff_conversation_reads
- 20261101000000_archived_conversations
- 20261102000000_shared_request_conversations
- 20261102010000_conversation_meetings
- 20261106010000_quotation_acceptance_agreement
- 20261106010000_staff_workload
- 20261106130000_project_workspace
- 20261107110000_project_deliverables
- 20261108120000_client_project_interactions
- 20261109120000_project_team_lead
- 20261109130000_project_conversations
- 20261114120000_attendance_notifications
- 20261115040100_normalize_request_lifecycle
- 20261115120000_public_service_inquiries
- 20261116090000_project_workspace_reviews
- 20261116130000_project_workspace_review_integrity
- 20261117120000_leave_requests
- 20261117140000_service_operation_logs
- 20261117170000_service_operation_log_actor_name
- 20261117180000_service_operation_log_failure_diagnostics
- 20261117190000_service_operation_log_audit_context
- 20261121140000_leave_verification_notices
- 20261121160000_adjustment_review
- 20261121190000_correction_pending_notifications
- 20261121200000_overtime_pending_notifications
- 20261122140000_leave_pending_notifications_backfill
- 20261124120000_billing_core
- 20261201120000_expense_receipts_projects
- 20261202120000_public_service_slugs
- 20261202140000_recurring_invoice_drafts
- 20261203120000_inquiry_conversations
- 20261203150000_live_conversation_access
- 20261203160000_conversation_message_read_markers
- 20261203190000_inquiry_inbox_updates
- 20261203200000_inquiry_assignment_updates
- 20261204000000_paymongo_test_checkout
- 20261204010000_xendit_test_checkout
- 20261204020000_service_message_history_and_live_checkout
- 20261204030000_service_payment_refunds_and_invitation_receipts
- 20261206000000_admin_access_profiles
- 20261206010000_named_admin_access_roles
- 20261206020000_admin_page_access
- 20261206040000_xendit_invoice_checkout
- 20261206060000_guest_inquiry_terms_acceptance
- 20261207000000_guard_conversation_access_broadcast
- 20261207020000_billing_vendor_bills
- 20261207100000_replace_legacy_service_catalog
- 20261207110000_delete_unused_legacy_services
- 20261210000000_internal_group_conversations
- 20261210120000_payroll_employee_destinations
- 20261211000000_isolate_conversation_realtime_broadcasts
- 20261211100000_project_chat_consultations
- 20261212100000_deliverables_without_attachments
- 20261212120100_client_review_staff_chats
