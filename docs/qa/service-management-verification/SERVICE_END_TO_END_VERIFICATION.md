# End-to-end service verification

Nine required business outcomes reached their end conditions within the tested fixed-price branch. They share five scenarios, each executed twice. Two broader journeys remain incomplete. Results apply to the specified starting states and goals.

## Two independent executions

[Direct API](evidence/flow.txt) and [browser transport](evidence/linkedBrowser.txt) used fresh PGlite databases with distinct synthetic IDs. The latter recorded 59 Chromium fetches across six isolated actor contexts. The test adapter loads a same-origin Next.js page, assigns the synthetic session token to that page's sessionStorage and sends each /api call through Next.js to the ephemeral Express listener. The original response assertions and Prisma readbacks run in both executions. See [adapter](evidence/bridge.cjs.txt), [test staging](evidence/bridge.py.txt) and [executable assertions](../../../apps/api/tests/service-verification.test.ts). This verifies transport and application behavior. The adapter supplies requests programmatically. User sign-in, form serialization and visible feedback are evaluated only where individual UI tests exercise them.

| Family                      | Case         | Evidence of completion in each execution                                                                                                                                                                                                                                                                                    |
| --------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration to completion | SVC-L04      | ADMIN creates active PHP 1,000 service and package. Owner submits. Current Head accepts. Owner accepts the fixed quote. One PLANNED project references that quote and client. Completion succeeds after the checks below.                                                                                                   |
| Publication and withdrawal  | SVC-L01      | Withdrawing removes the listing, rejects fresh submission with 409 and retains the SUBMITTED request. Restoring the service restores visibility.                                                                                                                                                                            |
| Department routing          | SVC-L05      | Initially only the original Head can open the request. A service edit reverses the 200/404 pair. Restoring the mapping after acceptance leaves access with the accepting department.                                                                                                                                        |
| Review and assignment       | SVC-L04      | Stored request matches Head, client, service and department. Workload contains the project and initial staffing row.                                                                                                                                                                                                        |
| Reassignment                | SVC-L04      | Different employee and assignment on the same project. Independent ProjectStaff and workload identities agree for both steps. Two staffing approval events persist.                                                                                                                                                         |
| Refusal and cancellation    | SVC-L02, L03 | Foreign cancellation gets 409. Decline yields CLOSED, owner cancellation yields CANCELLED. Neither creates a project. Subsequent accept fails with 409. Each has one corresponding log.                                                                                                                                     |
| Payment gate                | SVC-L04      | No upfront payment required. After delivery, unpaid completion returns 409 and request remains ACTIVATED. Admin creates and issues an invoice and posts a synthetic manual payment. Exactly one payment persists. Paid but unapproved delivery still prevents completion.                                                   |
| Completion and reporting    | SVC-L04      | Replacement completes the task and sends delivery. Client approves. Completion returns 200. Stored request CONCLUDED, project COMPLETED, no active workload and exact request in the concluded inbox. One acceptance log.                                                                                                   |
| Failure, retry and recovery | SVC-L01–05   | Same submission key returns the identical 201 receipt and one submission audit. Duplicate service rejected with 409 and no extra creation log. Cancellation after acceptance and completion with pending tasks fail. Correcting prerequisites permits completion. A protected unrelated request is identical at suite exit. |

## Stored identity cross-check

| Run           | Case | Request                   | Service                   | Client                    | Package                   |
| ------------- | ---- | ------------------------- | ------------------------- | ------------------------- | ------------------------- |
| flow          | L01  | cmxx8gw4b0012skuztpkcxppb | cmxx8gvzj000zskuz0zrsu00j | cmxx8gvl60000skuzxp7n28ro | cmxx8gvzp0010skuzivoe2y2d |
| flow          | L02  | cmxx8gwho0016skuztqvlce7z | cmxx8gvzj000zskuz0zrsu00j | cmxx8gvl60000skuzxp7n28ro | cmxx8gvzp0010skuzivoe2y2d |
| flow          | L03  | cmxx8gwtl0019skuzib6rgqur | cmxx8gvzj000zskuz0zrsu00j | cmxx8gvl60000skuzxp7n28ro | cmxx8gvzp0010skuzivoe2y2d |
| flow          | L04  | cmxx8gx1o001cskuzsd0xr13v | cmxx8gvzj000zskuz0zrsu00j | cmxx8gvl60000skuzxp7n28ro | cmxx8gvzp0010skuzivoe2y2d |
| flow          | L05  | cmxx8h1to0032skuz9ugi6fnj | cmxx8gvzj000zskuz0zrsu00j | cmxx8gvl60000skuzxp7n28ro | cmxx8gvzp0010skuzivoe2y2d |
| linkedBrowser | L01  | cmxx92xk10012a8uz545pn5mq | cmxx92wun000za8uz77gvgyhl | cmxx92np80000a8uzf2opjygt | cmxx92wus0010a8uzavl5nuhh |
| linkedBrowser | L02  | cmxx92xp70016a8uzfr2cqm5i | cmxx92wun000za8uz77gvgyhl | cmxx92np80000a8uzf2opjygt | cmxx92wus0010a8uzavl5nuhh |
| linkedBrowser | L03  | cmxx92z7d0019a8uz975j7xkp | cmxx92wun000za8uz77gvgyhl | cmxx92np80000a8uzf2opjygt | cmxx92wus0010a8uzavl5nuhh |
| linkedBrowser | L04  | cmxx92zad001ca8uzd691e29b | cmxx92wun000za8uz77gvgyhl | cmxx92np80000a8uzf2opjygt | cmxx92wus0010a8uzavl5nuhh |
| linkedBrowser | L05  | cmxx931gg0032a8uzbalwqx5m | cmxx92wun000za8uz77gvgyhl | cmxx92np80000a8uzf2opjygt | cmxx92wus0010a8uzavl5nuhh |

| Run           | Step           | Request                   | Project                   | Employee                  | Assignment                |
| ------------- | -------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- |
| flow          | L04 staffing 1 | cmxx8gx1o001cskuzsd0xr13v | cmxx8gybl001qskuzm5dikuyu | cmxx8gvuy000tskuz5wx87qvs | cmxx8gywg0026skuzi9mbyp0f |
| flow          | L04 staffing 2 | cmxx8gx1o001cskuzsd0xr13v | cmxx8gybl001qskuzm5dikuyu | cmxx8gynb0025skuzvcupssig | cmxx8gzpf002eskuztr7yxfxs |
| linkedBrowser | L04 staffing 1 | cmxx92zad001ca8uzd691e29b | cmxx92zlh001qa8uz3y7mteng | cmxx92ntv000ta8uzye0825mi | cmxx92zrh0026a8uz8asjhl3z |
| linkedBrowser | L04 staffing 2 | cmxx92zad001ca8uzd691e29b | cmxx92zlh001qa8uz3y7mteng | cmxx92zof0025a8uzxit7jgmb | cmxx9304l002ea8uz4sbch7in |

The first execution used department cmxx8gvua000rskuzrsm0csrq. The browser execution used cmxx92ntd000ra8uz6t2838ff. Identity checks compare values within one execution. Separate test invocations generate fresh rows.

## Incomplete extensions

1. Full visible-control journey with role changes on one record. Guest and signed-in booking, acceptance, cancellation, scoped overviews and capacity have separate browser fixtures. The warmed handoff passed after a cold navigation failure. This cannot establish one uninterrupted UI path, complete accessibility or all aggregate reports.
2. Bespoke quotation with mandatory commencement payment through final reporting. Existing request-workflow tests cover approval, requirements, staffing and activation. The activation fixture directly sets VERIFIED on a test payment. A complete simulated provider callback through downstream collection and reporting was not demonstrated. Live payments and notification delivery are excluded.

A separate destructive-operation race failed. See SVC-DEF-001. Completion on L04 does not cover concurrent removal or establish universal retention.
