# PG-063 existing test baseline

All entries are static. Any future execution is **PLANNED — NOT EXECUTED**. Preserve full assertion expressions and their original parameterization, control flow, screenshot settings, fixture hooks, and registration. The line inventory lists expression starts. For multiline expectations follow the entire expression through its original closing token. The line numbers apply to the recorded entry HEAD.

| Source                                                 | Approved mapping         | Preservation and execution unit                                                                                                                                                                                                                         |
| ------------------------------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/web/e2e/staff-workload/staff-workload.spec.ts     | T019 / V131, V132        | L5–502 is the original management journey inclusive of all existing screenshots, 390px branches and restoration. L503–EOF is the separate former-allocation flow. Run both original declarations unchanged. Added checks use independent fixture lanes. |
| apps/web/e2e/staff-workload/page-16-regression.spec.ts | T016–T018                | L88 recovery, L137 retained form/retry, L207 page reset and name/position/specialty iterations at L248, L266 team and availability. Preserve whole test bodies and register each declaration independently.                                             |
| apps/api/tests/features/workload/availability.test.ts  | T002/T008/T009           | Retain parent L10 and all original nested cases L226/265/287/310/330. Include attendance, head revocation and both calendar histories. Do not infer child success from the parent exit.                                                                 |
| apps/api/tests/api-system-regression.test.ts           | T002/T011                | Parent L6, workload children L71/L88/L218/L288. Keep unrelated Settings and error cases in their original registration and account for sibling outcomes separately.                                                                                     |
| apps/api/tests/request-inbox.test.ts                   | T013/T015                | Keep the complete workload child from L1567 including scoped capacity and former-allocation paths. Preserve remaining parent children.                                                                                                                  |
| apps/web/test/workload.test.mjs                        | T005 supporting baseline | Both unit declarations remain existing source references. T005 requires its own threshold and precedence assertions. Existing source evidence does not count as a new PG-063 primary selection.                                                         |
| apps/web/e2e/auth/portal-regression.spec.ts:13–77      | T001                     | Four expanded non-head declarations preserve Settings navigation, token retention, phase-specific redirects and denial checks. The independent head declaration keeps the Monday request and reload. Keep the existing account and cleanup fixtures.    |

## Accounting

Thirty unique case families: 15 new, 8 additive, 3 existing, 4 defer. Twenty-six implementable cases. Fourteen retained primary file/parent selections comprise eleven browser selections and three API parents. A retained API parent can cover several cases and includes separately reported nested iterations. Additive design groups are mapped per case, with original predicates retained exactly once. New primary declarations each register one selection. Per-lane selectors and proposed paths are in the execution plan. Execute already-covered predicates from their original test path; do not migrate them into a replacement declaration.

## apps/web/e2e/staff-workload/staff-workload.spec.ts

T019 / V131, V132. L5–502 is the original management journey inclusive of all existing screenshots, 390px branches and restoration. L503–EOF is the separate former-allocation flow. Run both original declarations unchanged. Added checks use independent fixture lanes.

```text
5 test("department head manages capacity and reviews real allocation state", async ({
23 if (url.pathname === "/api/auth/me")
25 if (url.pathname === "/api/auth/settings")
35 if (url.pathname === "/api/workload/capacity") {
36 expect(route.request().postDataJSON()).toMatchObject({
44 if (url.pathname === "/api/workload/assignment") {
45 expect(route.request().postDataJSON()).toMatchObject({
54 if (url.pathname === "/api/workload")
126 await expect(
129 await expect(
140 await expect(
146 await expect(overview).toHaveAttribute("aria-busy", "false")
166 expect(cards).toHaveLength(4)
167 for (const card of cards) {
173 expect(card.height).toBeCloseTo(rowHeight, 0)
174 expect(card.overflow).toBe(0)
177 await expect(overview.getByRole("article")).toHaveCount(4)
179 await expect(overview.getByRole("img")).toHaveCount(0)
180 await expect(
186 await expect(
189 await expect(
193 await expect(weekButton).toHaveAccessibleName(
196 await expect(weekButton).toHaveText("")
205 await expect(calendar).toHaveCount(0)
207 await expect(
213 await expect(
219 await page.screenshot({
227 await expect(
234 await expect(calendar).toHaveCount(0)
235 await expect(weekButton).toHaveAccessibleName(
238 await expect(weekButton).toBeFocused()
248 await expect(
252 await expect(
256 expect(saved).toBe(false)
258 await expect(timeOff).toBeFocused()
259 await expect(timeOff).toHaveAccessibleDescription(
262 await expect(timeOff).toHaveCSS(
266 await expect(
272 await expect(timeOff).not.toHaveAttribute("aria-invalid", "true")
273 await expect(timeOff).toHaveAttribute("aria-describedby", "capacity-help")
274 await page.screenshot({
279 await expect(page.getByRole("dialog")).toHaveCount(0)
280 await expect(page.getByText("0 / 32 hrs", { exact: true })).toBeVisible()
282 await expect(page.getByText("No assignments this week.")).toBeVisible()
283 await expect(page.getByRole("dialog")).toHaveCSS("opacity", "1")
284 await page.screenshot({
293 await expect(
304 await expect(staffingDialog).toContainText("Website Design and Development")
305 await expect(staffingDialog).toContainText(
315 await expect(
318 await expect(
328 await expect(
341 await expect(projectOption).toContainText(
350 await expect(
359 await expect(calendar).toHaveCount(0)
360 await expect(page.getByLabel("End date", { exact: true })).toHaveValue(
363 await expect(
366 await page.screenshot({
371 await page.setViewportSize({ width: 390, height: 844 })
376 expect(dialogBounds!.x).toBeGreaterThanOrEqual(14)
377 expect(dialogBounds!.x + dialogBounds!.width).toBeLessThanOrEqual(376)
378 expect(
383 await page.screenshot({
387 await page.setViewportSize(viewport)
389 await expect(page.getByRole("dialog")).toHaveCount(0)
390 await expect(page.getByText("10 / 32 hrs", { exact: true })).toBeVisible()
391 await expect(
397 await expect(overview.getByRole("img")).toHaveCount(0)
401 await expect(
405 await expect(
413 await expect(
419 await expect(page.getByText("12 / 32 hrs", { exact: true })).toBeVisible()
424 await expect(
428 await expect(
431 await expect(page.getByRole("dialog")).toContainText("Brand Identity")
434 await expect(page.getByRole("dialog")).toHaveCSS("opacity", "1")
435 await page.screenshot({
440 await expect(page.getByRole("dialog")).toHaveCount(0)
443 await expect(weekButton).toHaveAccessibleName(
446 await expect(page.getByText("50 / 32 hrs", { exact: true })).toBeVisible()
447 await expect(overview.getByRole("img")).toHaveCount(0)
448 await expect(overview.getByRole("progressbar")).toHaveCount(1)
449 await expect(overview.getByText("156%", { exact: true })).toBeVisible()
450 await expect(
457 await page.screenshot({
461 await page.setViewportSize({ width: 390, height: 844 })
462 await expect(
470 expect(
479 await page.screenshot({
484 await expect(calendar).toBeVisible()
486 expect(calendarBounds!.x).toBeGreaterThanOrEqual(8)
487 expect(calendarBounds!.x + calendarBounds!.width).toBeLessThanOrEqual(382)
488 await page.screenshot({
493 await expect(calendar).toHaveCount(0)
494 await expect(weekButton).toBeFocused()
497 await expect(overview.getByRole("img")).toHaveCount(0)
498 await expect(overview.getByRole("progressbar")).toHaveCount(1)
499 await expect(overview).not.toContainText("NaN")
503 test("department head can reassign or remove allocations for former staff", async ({
517 if (url.pathname === "/api/auth/me")
519 if (url.pathname === "/api/auth/settings")
529 if (url.pathname === "/api/workload/assignment/stale-allocation") {
530 expect(route.request().method()).toBe("DELETE")
534 if (url.pathname === "/api/workload")
586 await expect(attention).toContainText("Former Staff")
587 await expect(attention).toContainText("8 hrs/week")
593 await expect(reassign.getByLabel("Hours per week")).toHaveValue("8")
594 await expect(reassign.getByLabel("End date")).toHaveValue("2026-11-09")
596 await expect(page.getByRole("option", { name: /Maria Santos/ })).toBeVisible()
597 await expect(page.getByRole("option", { name: /Former Staff/ })).toHaveCount(
610 await expect(
621 expect(removed).toBe(true)
624 expect(refreshedBody.projects[0].staff).toEqual([])
632 await expect(cleanedUp).not.toContainText("Former Staff")
633 await expect(
```

## apps/web/e2e/staff-workload/page-16-regression.spec.ts

T016–T018. L88 recovery, L137 retained form/retry, L207 page reset and name/position/specialty iterations at L248, L266 team and availability. Preserve whole test bodies and register each declaration independently.

```text
88 test("[P16-WEB-001] workload read failure exposes retry and recovers", async ({
99 if (url.pathname === "/api/auth/me")
101 if (url.pathname === "/api/auth/settings")
111 if (url.pathname === "/api/workload") {
112 if (!shouldRecover)
127 await expect(table.getByRole("alert")).toContainText(
130 expect(recoveredReads).toBe(0)
133 await expect(table.getByText("Maria Santos", { exact: true })).toBeVisible()
134 expect(recoveredReads).toBe(1)
137 test("[P16-WEB-002] rejected capacity write keeps values for retry", async ({
148 if (url.pathname === "/api/auth/me")
150 if (url.pathname === "/api/auth/settings")
154 if (url.pathname === "/api/workload/capacity") {
155 expect(route.request().method()).toBe("PUT")
156 expect(route.request().postDataJSON()).toMatchObject({
162 if (capacityWrites === 1)
170 if (url.pathname === "/api/workload")
179 await expect(table.getByText("Maria Santos", { exact: true })).toBeVisible()
195 await expect(dialog.getByRole("alert")).toContainText(
198 await expect(scheduled).toHaveValue("36")
199 await expect(timeOff).toHaveValue("4")
202 await expect(dialog).toHaveCount(0)
203 await expect(table).toContainText("0 / 32 hrs")
204 expect(capacityWrites).toBe(2)
207 test("[P16-WEB-003] clearing search resets pagination to page one", async ({
216 if (url.pathname === "/api/auth/me")
218 if (url.pathname === "/api/auth/settings")
222 if (url.pathname === "/api/workload")
238 await expect(table.getByText("Test Staff 1", { exact: true })).toBeVisible()
239 await expect(directory.getByRole("status")).toHaveText(/Showing 1.*10 of 12/)
240 await expect(nextPage).toBeEnabled()
242 await expect(
245 await expect(directory.getByRole("status")).toHaveText(/Showing 11.*12 of 12/)
248 for (const query of ["Zara", "Strategist", "Needlework"]) {
250 await expect(
253 await expect(directory.getByRole("status")).toHaveText(/Showing 1.*1 of 1/)
256 await expect(search).toHaveValue("")
257 await expect(directory.getByRole("status")).toHaveText(/Showing 1.*10 of 12/)
258 await expect(nextPage).toBeEnabled()
261 await expect(
266 test("[P16-WEB-004] team and availability filters select matching staff", async ({
275 if (url.pathname === "/api/auth/me")
277 if (url.pathname === "/api/auth/settings")
281 if (url.pathname === "/api/workload")
295 await expect(
298 await expect(directory.getByRole("status")).toHaveText(/Showing 1.*6 of 6/)
299 await expect(table.getByText("Test Staff 1", { exact: true })).toHaveCount(0)
305 await expect(
308 await expect(table).toContainText("Overloaded")
309 await expect(directory.getByRole("status")).toHaveText(/Showing 1.*1 of 1/)
310 await expect(table.getByText("Test Staff 7", { exact: true })).toHaveCount(0)
```

## apps/api/tests/features/workload/availability.test.ts

T002/T008/T009. Retain parent L10 and all original nested cases L226/265/287/310/330. Include attendance, head revocation and both calendar histories. Do not infer child success from the parent exit.

```text
10 test(
223 assert.equal(response.status, 200, await response.clone().text())
226 await t.test(
231 assert.equal(member.planning.requirement.totalHours, 24)
232 assert.deepEqual(
236 assert.equal(
240 assert.equal(member.planning.requirement.days[5]!.isWorkingDay, false)
241 assert.equal(member.capacity!.scheduledHours, 30)
242 assert.equal(member.capacity!.timeOffHours, 6)
243 assert.equal(member.assignments[0]!.weeklyHours, 28) // Full overlapping week, no proration.
244 assert.equal(member.planning.confirmedAvailableSlots, null)
246 assert.equal(headRow.planning.requirement.totalHours, null)
247 assert.equal(headRow.planning.requirement.knownHours, 18)
248 assert.equal(
252 assert.equal(headRow.capacity, null) // Policy is not substituted for missing capacity.
253 assert.equal(
260 assert.equal(next.planning.requirement.totalHours, 20)
261 assert.equal(next.capacity, null)
262 assert.equal(next.assignments.length, 1) // Existing inclusive allocation end.
265 await t.test(
270 assert.equal(headRow.planning.commitments.length, 4)
271 assert.equal(headRow.planning.overlaps.length, 1)
272 assert.ok(
279 assert.deepEqual(
284 assert.equal((await rows(foreign))[0]!.planning.commitments.length, 1)
287 await t.test(
292 for (const events of [internal.events, clients]) {
293 assert.ok(
299 assert.equal(
307 assert.equal(headRow.planning.commitments.length, 4)
310 await t.test(
320 assert.deepEqual(await rows(), before)
325 assert.deepEqual(await rows(), before)
326 assert.equal(await prisma.projectStaff.count(), 1)
327 assert.equal(await prisma.workloadCapacity.count(), 1)
330 await t.test(
333 assert.equal(
337 for (const who of [staff, admin, client])
338 assert.equal((await get(who)).status, 403)
343 assert.equal((await get()).status, 403)
```

## apps/api/tests/api-system-regression.test.ts

T002/T011. Parent L6, workload children L71/L88/L218/L288. Keep unrelated Settings and error cases in their original registration and account for sibling outcomes separately.

```text
6 test(
22 for (const role of roles) {
49 assert.equal(response.headers.get("cache-control"), "no-store")
50 assert.equal(response.headers.get("x-content-type-options"), "nosniff")
51 assert.equal(response.headers.get("x-powered-by"), null)
52 assert.equal(response.headers.get("set-cookie"), null)
60 assert.equal(response.status, 200)
62 assert.equal(session.user.role, role)
63 assert.equal(session.token.split(".").length, 3)
64 assert.equal("passwordHash" in session.user, false)
68 for (const role of roles) await login(role)
71 await t.test("current read routes require authentication", async () => {
72 for (const path of [
77 assert.equal((await request(path)).status, 401, path)
79 for (const role of roles) {
80 assert.equal((await request("/auth/settings", role)).status, 200)
81 assert.equal(
88 await t.test("new mutations reject anonymous requests", async () => {
89 for (const [path, method] of [
101 assert.equal(
106 assert.equal(await prisma.workloadCapacity.count(), 0)
107 assert.equal(await prisma.projectStaff.count(), 0)
110 await t.test(
120 for (const role of roles) {
126 assert.equal(
131 assert.equal(
142 assert.deepEqual(saved.preferences, expectedSettings)
143 for (const invalid of [
148 assert.equal(
156 assert.equal(user.role, role)
157 assert.deepEqual(user.settings, expectedSettings)
158 assert.deepEqual(
218 await t.test(
221 for (const role of ["USER", "ADMIN", "SUPERADMIN"] as const) {
222 assert.equal(
227 for (const invalid of [
239 assert.equal(response.status, 400)
241 assert.ok(payload.error.length > 0)
243 assert.equal(await prisma.workloadCapacity.count(), 0)
244 for (const employeeId of [outsider.id, memberWithoutAccount.id]) {
245 assert.equal(
255 assert.equal(await prisma.workloadCapacity.count(), 0)
256 for (let replay = 0; replay < 2; replay++) {
257 assert.equal(
263 assert.equal(await prisma.workloadCapacity.count(), 1)
265 assert.equal(saved.updatedById, "STAFF")
266 assert.equal(saved.scheduledHours, 40)
267 assert.equal(saved.timeOffHours, 8)
269 assert.equal(response.status, 200)
276 assert.deepEqual(
280 assert.equal(payload.staff[0]!.capacity!.timeOffHours, 8)
284 assert.equal(nextWeek.staff[0]!.capacity, null)
288 await t.test(
299 assert.equal(
303 assert.equal(
312 assert.equal(
323 await t.test(
330 assert.equal(
340 assert.equal(
344 assert.equal((await request("/auth/me", "USER")).status, 401)
345 assert.equal(
353 assert.equal((await request("/auth/me", "STAFF")).status, 200)
354 assert.equal(
```

## apps/api/tests/request-inbox.test.ts

T013/T015. Keep the complete workload child from L1567 including scoped capacity and former-allocation paths. Preserve remaining parent children.

```text
1657 assert.equal((await save(input)).status, 200)
1658 assert.equal(
1662 assert.equal(
1666 for (const employee of [
1672 assert.equal(
1676 assert.equal((await save(input, admin)).status, 403)
1677 assert.equal((await save(input, superadmin)).status, 403)
1678 assert.equal((await save({ ...input, timeOffHours: 41 })).status, 400)
1679 assert.equal((await save({ ...input, scheduledHours: -1 })).status, 400)
1680 assert.equal((await save({ ...input, week: "2026-11-03" })).status, 400)
1682 assert.equal(result.status, 200)
1689 assert.deepEqual(
1693 assert.equal(
1698 assert.equal(
1713 assert.equal(blocked.status, 409)
1744 assert.deepEqual(
1759 assert.equal(
1764 assert.equal(
1769 for (const employee of [
1775 assert.equal(
1779 assert.equal((await assign(allocation)).status, 200)
1780 assert.equal(
1785 assert.equal((await assign(allocation, otherHead)).status, 409)
1789 assert.equal(assignment.weeklyHours, 26)
1816 assert.deepEqual(staleAllocation, {
1825 assert.equal(
1838 assert.equal(nextBody.staff[0]!.assignments.length, 0)
1874 assert.deepEqual(transferredAllocation, {
1883 assert.equal(
1887 assert.equal(
1897 assert.equal(
1906 assert.equal(
1915 assert.equal(
```

## apps/web/test/workload.test.mjs

T005 supporting baseline. Both unit declarations remain existing source references. T005 requires its own threshold and precedence assertions. Existing source evidence does not count as a new PG-063 primary selection.

```text
16 test("policy duration targets and known meetings do not change manual weekly capacity", () => {
26 assert.equal(baseline.capacity, 32)
27 assert.equal(baseline.assigned, 10)
28 assert.deepEqual(getWorkloadMetrics({ ...staff, planning }), baseline)
30 assert.equal(missing.capacity, null)
31 assert.equal(missing.availability, "Needs setup")
34 test("unknown allocation hours and current HR status are not free capacity", () => {
39 assert.equal(unknown.unknown, true)
40 assert.equal(unknown.availability, "Needs setup")
41 assert.equal(
45 assert.equal(
49 assert.equal(
```

## Retained iteration assignment

### Original Playwright iteration boundaries

| Parent variant | Concrete retained lane                                                      | Evidence scope                                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V129           | Zara, Strategist and Needlework, each through the original loop at P16 L248 | Each loop iteration keeps every original expectation, then preserves the separate search-clear and page-one checks after the loop.                                                      |
| V130           | Original team selection, then original availability selection               | Each original intermediate expectation and combined result at L266–EOF.                                                                                                                 |
| V131           | Entry viewport through L370                                                 | Keep every assertion and screenshot in source order, including the original card-loop expectations at L167. Record exact card order, original measured viewport and actual screenshots. |
| V131           | 390×844, L371–386                                                           | Preserve compact-width predicates and the original measured table interaction.                                                                                                          |
| V131           | Restored entry viewport, L387–460                                           | Preserve subsequent details and mutation assertions and screenshots at the restored width.                                                                                              |
| V131           | 390×844, L461–502                                                           | Preserve subsequent narrow assertions and screenshots.                                                                                                                                  |
| V132           | Former replacement, then separate retained remove branch at L503–EOF        | Preserve both exact fixture operations in source order with separate outcome traces.                                                                                                    |

Preserve the source snapshot names, screenshot call parameters, guards and conditional hooks verbatim. Expectation starts printed above bind to the lane containing their original source location. Retained fixtures whose later steps share a mutation record the precise first failed prerequisite and downstream reachability at execution.

- T001 (Portal admission): V001 anonymous → /login; V002 USER → /dashboard; V003 ordinary STAFF → /module; V004 former head → /module; V005 ADMIN → /module; V006 SUPERADMIN → /module; V007 current STAFF head → Settings-independent workload body. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T002 (Independent head authorization): V008 GET head valid; V009 GET no bearer; V010 GET expired access; V011 GET revoked session; V012 GET USER; V013 GET STAFF non-head; V014 GET ADMIN; V015 GET SUPERADMIN; V016 GET former head; V017 PUT capacity, no bearer; V018 PUT capacity, expired session; V019 PUT capacity, USER; V020 PUT capacity, ordinary STAFF; V021 PUT capacity, ADMIN; V022 PUT capacity, SUPERADMIN; V023 PUT capacity, former head; V024 PUT assignment, no bearer; V025 PUT assignment, expired session; V026 PUT assignment, USER; V027 PUT assignment, ordinary STAFF; V028 PUT assignment, ADMIN; V029 PUT assignment, SUPERADMIN; V030 PUT assignment, former head; V031 DELETE assignment, no bearer; V032 DELETE assignment, expired session; V033 DELETE assignment, USER; V034 DELETE assignment, ordinary STAFF; V035 DELETE assignment, ADMIN; V036 DELETE assignment, SUPERADMIN; V037 DELETE assignment, former head. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T008 (Attendance policy requirements): V074 retained midweek switch; V075 cancelled policy; V076 missing coverage; V077 explicit rest; V078 separate time zones. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T009 (Known calendar commitments): V079 retained UTC window, cancelled/complete/pending and touching/intersecting; V080 ordinary staff profile; V081 head has no Employee linkage. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T011 (Capacity write and replay): V087 retained owner/role/FK group; V088 create 40/8; V089 repeat 40/8; V090 change 42.5/0; V091 same Employee next Monday; V092 local ON_LEAVE and INACTIVE. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T013 (Assignment eligibility and ownership): V103 retained authorized workflow; V104 pending workflow; V105 foreign accepted department; V106 ON_HOLD/terminal project; V107 invalid employee; V108 no previous row; V109 same employee editing; V110 unrelated extra payload key. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T015 (Staffing effects and allowed replacements): V121 own active allocation; V122 same employee edit; V123 replace former employee with eligible local; V124 existing destination row; V125 notification actor recipient excluded; V126 removal repeat. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T016 (Initial load failure recovery): V127 original P16-WEB-001 initial 503 then configured GET success. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T017 (Capacity failure recovery): V128 original P16-WEB-002 rejected capacity write and retry. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T018 (Local search, pagination and filters): V129 original P16-WEB-003 name, position, skill, clear; V130 original P16-WEB-004 team and availability intersection. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
- T019 (Original head workflow and former allocation UI): V131 retained head workflow desktop and 390×844; V132 former replacement and removal. Treat supplemental test-only observations as separate from retained predicates and do not fail fast from one independently reachable lane into another.
