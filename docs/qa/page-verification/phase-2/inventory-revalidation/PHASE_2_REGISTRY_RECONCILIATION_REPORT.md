# Registry reconciliation

Static revalidation at 6c4b5d9ec89c6c439068109c41d3f7b92e27db29. Future runtime checks are planned and were not executed.

The original 552b0cd6 tree has 71 definitions, 63 PG identities and eight aliases. Git reports 21 route file additions and no deletions. PG-002 was replaced functionally: original AccountManagementPage no longer owns the route. The current /accounts redirect lands at the same EmployeeManagementPage as PG-023 under a separate Administration policy. The clients entry uses PG-019 ClientManagementPage with a separate policy. Keep both gate checks and former account-operation parity under supplemental review. No earlier omitted distinct page was identified from the original tree.

| Inventory | URL                                                     | Historical ID | Current owner | Class | Disposition                                                               |
| --------- | ------------------------------------------------------- | ------------- | ------------- | ----- | ------------------------------------------------------------------------- |
| INV-001   | /                                                       | PG-001        | PG-001        | D     | Historical coverage reference ../PG-001; review change impact             |
| INV-002   | /about                                                  | ?             | PG-064        | B     | Proposed cycle, no completion credit                                      |
| INV-003   | /accounts                                               | PG-002        | PG-002        | F/G   | Redirect ? /accounts/employees                                            |
| INV-004   | /accounts/clients                                       | ?             | PG-019        | E/H   | Administration entry with original shared feature and distinct route gate |
| INV-005   | /accounts/employees                                     | ?             | PG-023        | E/H   | Administration entry with original shared feature and distinct route gate |
| INV-006   | /attendance                                             | PG-003        | PG-003        | A     | Historical coverage reference ../PG-003; review change impact             |
| INV-007   | /attendance/adjustments                                 | PG-004        | PG-004        | A     | Historical coverage reference ../PG-004; review change impact             |
| INV-008   | /attendance/audit                                       | PG-005        | PG-005        | A     | Historical coverage reference ../PG-005; review change impact             |
| INV-009   | /attendance/check-ins                                   | PG-006        | PG-006        | A     | Historical coverage reference ../PG-006; review change impact             |
| INV-010   | /attendance/dashboard                                   | ?             | ?             | G     | Redirect ? /attendance/time-logs/overview                                 |
| INV-011   | /attendance/my                                          | AL-001        | AL-001        | G     | redirect("/attendance/check-ins")                                         |
| INV-012   | /attendance/my-payroll                                  | AL-002        | AL-002        | G     | redirect("/my-payroll")                                                   |
| INV-013   | /attendance/overview                                    | PG-007        | PG-007        | A     | Historical coverage reference ../PG-007; review change impact             |
| INV-014   | /attendance/policies/assignments                        | AL-003        | AL-003        | G     | redirect("/attendance/policies/management")                               |
| INV-015   | /attendance/policies/management                         | PG-008        | PG-008        | A     | Historical coverage reference ../PG-008; review change impact             |
| INV-016   | /attendance/policies/overview                           | PG-009        | PG-009        | A     | Historical coverage reference ../PG-009; review change impact             |
| INV-017   | /attendance/records                                     | AL-004        | AL-004        | G     | redirect("/attendance/time-logs/records")                                 |
| INV-018   | /attendance/requests/corrections                        | PG-010        | PG-010        | A     | Historical coverage reference ../PG-010; review change impact             |
| INV-019   | /attendance/requests/leave                              | PG-011        | PG-011        | A     | Historical coverage reference ../PG-011; review change impact             |
| INV-020   | /attendance/requests/overtime                           | PG-012        | PG-012        | A     | Historical coverage reference ../PG-012; review change impact             |
| INV-021   | /attendance/requests/overview                           | PG-013        | PG-013        | A     | Historical coverage reference ../PG-013; review change impact             |
| INV-022   | /attendance/settings                                    | AL-005        | AL-005        | G     | redirect("/attendance/policies/management")                               |
| INV-023   | /attendance/time-logs/audit                             | AL-006        | AL-006        | G     | redirect("/attendance/audit")                                             |
| INV-024   | /attendance/time-logs/overview                          | PG-014        | PG-014        | A     | Historical coverage reference ../PG-014; review change impact             |
| INV-025   | /attendance/time-logs/records                           | PG-015        | PG-015        | A     | Historical coverage reference ../PG-015; review change impact             |
| INV-026   | /billing-finance                                        | ?             | ?             | G     | Redirect ? /billing-finance/overview                                      |
| INV-027   | /billing-finance/[...path]                              | ?             | ?             | B/G   | See dispatcher crosswalk                                                  |
| INV-028   | /billing-logs                                           | PG-016        | PG-016        | D     | Historical coverage reference ../PG-016; review change impact             |
| INV-029   | /booked-services                                        | PG-017        | PG-017        | D     | Historical coverage reference ../PG-017; review change impact             |
| INV-030   | /calendar                                               | PG-018        | PG-018        | A     | Historical coverage reference ../PG-018; review change impact             |
| INV-031   | /clients                                                | PG-019        | PG-019        | D     | Historical coverage reference ../PG-019; review change impact             |
| INV-032   | /dashboard                                              | PG-020        | PG-020        | D     | Historical coverage reference ../PG-020; review change impact             |
| INV-033   | /departments                                            | PG-021        | PG-021        | D     | Historical coverage reference ../PG-021; review change impact             |
| INV-034   | /departments/overview                                   | PG-022        | PG-022        | D     | Historical coverage reference ../PG-022; review change impact             |
| INV-035   | /dev/logo-reveal                                        | ?             | ?             | I     | NODE_ENV development only; otherwise notFound                             |
| INV-036   | /employees                                              | PG-023        | PG-023        | D     | Historical coverage reference ../PG-023; review change impact             |
| INV-037   | /employees/overview                                     | PG-024        | PG-024        | D     | Historical coverage reference ../PG-024; review change impact             |
| INV-038   | /explore/projects                                       | ?             | PG-083        | B     | Proposed cycle, no completion credit                                      |
| INV-039   | /explore/projects/[slug]                                | ?             | PG-084        | B     | Proposed cycle, no completion credit                                      |
| INV-040   | /explore/services                                       | ?             | PG-085        | B     | Proposed cycle, no completion credit                                      |
| INV-041   | /explore/services/[id]                                  | ?             | PG-086        | B     | Proposed cycle, no completion credit                                      |
| INV-042   | /explore/services/[id]/inquire                          | ?             | PG-087        | B     | Proposed cycle, no completion credit                                      |
| INV-043   | /forgot-password                                        | ?             | PG-088        | B     | Proposed cycle, no completion credit                                      |
| INV-044   | /help                                                   | PG-025        | PG-025        | D     | Historical coverage reference ../PG-025; review change impact             |
| INV-045   | /internal/login                                         | PG-026        | PG-026        | A     | Historical coverage reference ../PG-026; review change impact             |
| INV-046   | /login                                                  | PG-027        | PG-027        | D     | Historical coverage reference ../PG-027; review change impact             |
| INV-047   | /messages                                               | PG-028        | PG-028        | D     | Historical coverage reference ../PG-028; review change impact             |
| INV-048   | /messages/oversight                                     | PG-029        | PG-029        | A     | Historical coverage reference ../PG-029; review change impact             |
| INV-049   | /module                                                 | PG-030        | PG-030        | A     | Historical coverage reference ../PG-030; review change impact             |
| INV-050   | /module/[moduleId]                                      | PG-031        | PG-031        | D     | Historical coverage reference ../PG-031; review change impact             |
| INV-051   | /module/administration/logs                             | ?             | PG-089        | B     | Proposed cycle, no completion credit                                      |
| INV-052   | /module/attendance-monitoring/logs                      | PG-032        | PG-032        | A     | Historical coverage reference ../PG-032; review change impact             |
| INV-053   | /module/billing-finance                                 | ?             | ?             | G     | Redirect ? /billing-finance/overview                                      |
| INV-054   | /module/payroll/approvals                               | PG-033        | PG-033        | A     | Historical coverage reference ../PG-033; review change impact             |
| INV-055   | /module/payroll/compensation                            | PG-034        | PG-034        | A     | Historical coverage reference ../PG-034; review change impact             |
| INV-056   | /module/payroll/disbursements                           | PG-035        | PG-035        | D     | Historical coverage reference ../PG-035; review change impact             |
| INV-057   | /module/payroll/payslips                                | PG-036        | PG-036        | A     | Historical coverage reference ../PG-036; review change impact             |
| INV-058   | /module/payroll/reconciliation                          | PG-037        | PG-037        | D     | Historical coverage reference ../PG-037; review change impact             |
| INV-059   | /module/payroll/reports                                 | PG-038        | PG-038        | D     | Historical coverage reference ../PG-038; review change impact             |
| INV-060   | /module/payroll/runs                                    | PG-039        | PG-039        | A     | Historical coverage reference ../PG-039; review change impact             |
| INV-061   | /module/payroll/settings                                | PG-040        | PG-040        | A     | Historical coverage reference ../PG-040; review change impact             |
| INV-062   | /module/people-hr/logs                                  | PG-041        | PG-041        | A     | Historical coverage reference ../PG-041; review change impact             |
| INV-063   | /module/project-management/logs                         | PG-042        | PG-042        | A     | Historical coverage reference ../PG-042; review change impact             |
| INV-064   | /module/service-operations/logs                         | PG-043        | PG-043        | D     | Historical coverage reference ../PG-043; review change impact             |
| INV-065   | /module/service-operations/workload                     | PG-044        | PG-044        | D     | Historical coverage reference ../PG-044; review change impact             |
| INV-066   | /my-payroll                                             | PG-045        | PG-045        | D     | Historical coverage reference ../PG-045; review change impact             |
| INV-067   | /my-payroll/concerns                                    | ?             | PG-090        | B     | Proposed cycle, no completion credit                                      |
| INV-068   | /my-payroll/payslips                                    | ?             | PG-091        | B     | Proposed cycle, no completion credit                                      |
| INV-069   | /privacy-policy                                         | ?             | PG-092        | B     | Proposed cycle, no completion credit                                      |
| INV-070   | /profile                                                | PG-046        | PG-046        | A     | Historical coverage reference ../PG-046; review change impact             |
| INV-071   | /project-management                                     | PG-047        | PG-047        | A     | Historical coverage reference ../PG-047; review change impact             |
| INV-072   | /project-management/departments/[departmentId]/projects | PG-048        | PG-048        | A     | Historical coverage reference ../PG-048; review change impact             |
| INV-073   | /project-management/overview                            | PG-049        | PG-049        | A     | Historical coverage reference ../PG-049; review change impact             |
| INV-074   | /project-showcase                                       | ?             | PG-093        | B     | Proposed cycle, no completion credit                                      |
| INV-075   | /project-workspace                                      | PG-053        | PG-053        | A     | Historical coverage reference ../PG-053; review change impact             |
| INV-076   | /project-workspace/[id]                                 | PG-054        | PG-054        | A     | Historical coverage reference ../PG-054; review change impact             |
| INV-077   | /project-workspace/new                                  | AL-007        | AL-007        | G     | redirect("/project-workspace")                                            |
| INV-078   | /project-workspace/overview                             | PG-055        | PG-055        | A     | Historical coverage reference ../PG-055; review change impact             |
| INV-079   | /projects                                               | PG-050        | PG-050        | A     | Historical coverage reference ../PG-050; review change impact             |
| INV-080   | /projects/[id]                                          | PG-051        | PG-051        | A     | Historical coverage reference ../PG-051; review change impact             |
| INV-081   | /projects/[id]/deliverables/[milestoneId]               | PG-052        | PG-052        | A     | Historical coverage reference ../PG-052; review change impact             |
| INV-082   | /register                                               | PG-056        | PG-056        | D     | Historical coverage reference ../PG-056; review change impact             |
| INV-083   | /request-inbox                                          | PG-057        | PG-057        | D     | Historical coverage reference ../PG-057; review change impact             |
| INV-084   | /request-inbox/overview                                 | PG-058        | PG-058        | D     | Historical coverage reference ../PG-058; review change impact             |
| INV-085   | /service-inquiries                                      | ?             | PG-094        | B     | Proposed cycle, no completion credit                                      |
| INV-086   | /service-requests                                       | PG-059        | PG-059        | D     | Historical coverage reference ../PG-059; review change impact             |
| INV-087   | /services                                               | PG-060        | PG-060        | D     | Historical coverage reference ../PG-060; review change impact             |
| INV-088   | /services/overview                                      | PG-061        | PG-061        | D     | Historical coverage reference ../PG-061; review change impact             |
| INV-089   | /settings                                               | PG-062        | PG-062        | A     | Historical coverage reference ../PG-062; review change impact             |
| INV-090   | /staff-workload                                         | PG-063        | PG-063        | A     | Historical coverage reference ../PG-063; review change impact             |
| INV-091   | /staff/my-payroll                                       | AL-008        | AL-008        | G     | redirect("/my-payroll")                                                   |
| INV-092   | /terms-of-use                                           | ?             | PG-095        | B     | Proposed cycle, no completion credit                                      |

## Provenance of added definitions

| URL                            | Earliest addition in checkout history                                                |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| /about                         | d0f12439 fix(web): improve public navigation, service inquiries, and scrolling       |
| /accounts/clients              | 230082a6 feat(admin): add page-level permissions and account management              |
| /accounts/employees            | 230082a6 feat(admin): add page-level permissions and account management              |
| /attendance/dashboard          | 7f8d40bd feat(attendance): add attendance and monitoring workspace                   |
| /billing-finance               | 7fbf2b27 feat(billing): add billing report, settings, expenses, and payments pages   |
| /billing-finance/[...path]     | 7fbf2b27 feat(billing): add billing report, settings, expenses, and payments pages   |
| /dev/logo-reveal               | c43ce32b feat: add Converyn logo loader and circular reveal transitions              |
| /explore/projects              | d0f12439 fix(web): improve public navigation, service inquiries, and scrolling       |
| /explore/projects/[slug]       | 4ff697cd feat: add project showcase management and public project pages              |
| /explore/services              | bd8ac1f7 Add public service discovery, guest inquiries, and web landing page         |
| /explore/services/[id]         | bd8ac1f7 Add public service discovery, guest inquiries, and web landing page         |
| /explore/services/[id]/inquire | bd8ac1f7 Add public service discovery, guest inquiries, and web landing page         |
| /forgot-password               | b3b93157 fix(web): forgot-password link opened a 404                                 |
| /module/administration/logs    | 230082a6 feat(admin): add page-level permissions and account management              |
| /module/billing-finance        | 7fbf2b27 feat(billing): add billing report, settings, expenses, and payments pages   |
| /my-payroll/concerns           | 6cec2afa feat(payroll): restructure staff payroll pages and enhance functionality    |
| /my-payroll/payslips           | 6cec2afa feat(payroll): restructure staff payroll pages and enhance functionality    |
| /privacy-policy                | 40ab494f Add legal pages and improve management validation, sorting, and breadcrumbs |
| /project-showcase              | 4ff697cd feat: add project showcase management and public project pages              |
| /service-inquiries             | bd8ac1f7 Add public service discovery, guest inquiries, and web landing page         |
| /terms-of-use                  | 40ab494f Add legal pages and improve management validation, sorting, and breadcrumbs |
