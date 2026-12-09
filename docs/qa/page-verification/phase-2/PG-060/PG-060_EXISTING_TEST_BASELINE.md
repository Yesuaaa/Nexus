# PG-060 Existing Test Baseline

Source anchors are relative to the repository root. Client and management page files live in `apps/web/src/features/services/pages/`. Public pages live in `apps/web/src/features/public-services/pages/`. The independently mounted APIs are in `apps/api/src/app.ts:97–110`, with business code in `apps/api/src/features/`. All runtime commands in this package are PLANNED — NOT EXECUTED.

33 unique cases, 30 implementable, 199 scored assertions (188 mandatory primary, eight mandatory supporting, three deferred), 160 runtime variants and three deferred entries. Layer totals Unit 3, API 12, Browser 11, Rewrite 1, Native 3, Deferred 3. Dispositions NEW 24, ADD 4, KEEP 2, DEFER 3.

- `apps/web/test/pg027-inquiry.test.mjs:8` covers bounded encoded context under a parent Node declaration. Keep its existing body and nested checks; the PG-060 new Unit lane adds service entry and precedence crosswalks without editing PG-027.
- `apps/api/tests/features/public-services/inquiries.test.ts:62` directly tests public service submission, consent denial, stale version, persistence and retry. It reaches service functions rather than HTTP middleware. The list/search test at line 7 covers the protected inbox scope, not the public catalog. Preserve both.
- `apps/api/tests/features/services/integrity.test.ts:7` and nested lanes at 44, 120 and 150 protect service relationships and integrity. `image-endpoints.test.ts` separately registers one parent with nested endpoint checks. Preserve parent/sibling outcomes separately from nested evidence.
- `apps/web/e2e/services/client.spec.ts:14,58–60,148–149,687` registers one disabled booking, nine sizing, two journey and one retry selection. The sizing and disabled-booking bodies are retained. Journey widths are 390 and 1280; retry and journey additions preserve original tests and registration counts.
- `apps/web/e2e/landing-services.spec.ts:339,364,378,432` covers legacy detail links, missing detail, back-state restoration and guest intake. Only guest intake is extended; the other exact observations remain supporting historical source anchors.
- `apps/web/e2e/services/services-directory.spec.ts:61,122` covers combined filters/sorting and search reset. Extend the first only. `services.spec.ts`, `services-form-validation.spec.ts` and `services-lifecycle.spec.ts` protect grant visibility, image/form behavior, active-delete denial, inert text and recovery. Preserve all original bodies.
- Evidence is static only. PG-059's history and cancellation evidence does not verify PG-060 submission or feedback.

| Case | Layer    | Disposition | Title                                  |
| ---- | -------- | ----------- | -------------------------------------- |
| T001 | Unit     | NEW         | Context parser                         |
| T002 | Unit     | NEW         | Guest validation                       |
| T003 | Unit     | NEW         | Pricing labels                         |
| T004 | API      | NEW         | Public directory exact population      |
| T005 | API      | NEW         | Public projection and detail           |
| T006 | API      | NEW         | Public input boundaries                |
| T007 | API      | NEW         | Independent client authorization       |
| T008 | API      | NEW         | Client eligibility and safe projection |
| T009 | API      | NEW         | Signed-in binding and snapshots        |
| T010 | API      | NEW         | Signed-in malformed and stale targets  |
| T011 | API      | NEW         | Signed-in replay and rollback          |
| T012 | API      | NEW         | Guest Terms and persistence            |
| T013 | API      | NEW         | Guest replay and budgets               |
| T014 | API      | NEW         | Management permissions                 |
| T015 | API      | NEW         | Management persistence                 |
| T016 | Browser  | ADD         | Client browse and retry                |
| T017 | Browser  | ADD         | Client package journey                 |
| T018 | Browser  | NEW         | Draft and handoff                      |
| T019 | Browser  | NEW         | Obsolete detail and teardown           |
| T020 | Browser  | NEW         | Client receipt and cold feedback       |
| T021 | Browser  | ADD         | Public detail and guest form           |
| T022 | Browser  | NEW         | Public catalog async                   |
| T023 | Browser  | KEEP        | Existing package layout                |
| T024 | Browser  | KEEP        | Existing disabled bookings             |
| T025 | Browser  | NEW         | Portal admission                       |
| T026 | Browser  | ADD         | Management directory and controls      |
| T027 | Rewrite  | NEW         | Real service journey                   |
| T028 | Native   | NEW         | Guest transaction                      |
| T029 | Native   | NEW         | Signed-in Repeatable Read              |
| T030 | Native   | NEW         | Public list snapshot characterization  |
| T031 | Deferred | DEFER       | ID/slug ambiguity                      |
| T032 | Deferred | DEFER       | Equal client names                     |
| T033 | Deferred | DEFER       | Booking freshness                      |

One planned selection per new declaration. Four additive groups extend existing declarations and introduce no registration sites; the package journey expands to two retained selections. The two existing-sufficient declarations expand to ten selections. Retained accounting is retry 1 + journey 2 + guest 1 + management 1 + sizing 9 + disabled 1 = 15. Selection totals are 24 new plus 15 retained. The journey and sizing are the multi-selection cases. Subtests used as supporting evidence do not become extra primary slots.

## Retained execution and exact predicate catalog

Six source declaration templates still yield fifteen registered selections. Preserve mocked hooks and fixtures from each declaration's full source interval. The guest form and receipt loops add six original phase/width observations under a single registration; they are not independent selections. Geometry and interaction evidence list each width, phase and assertion source line. Sizing expansion IDs V122–V130 are ordered by width then package count. Guest clipboard assertions are supporting evidence for preservation of the retained test and do not remediate PG-059.

| Case | Variant   | Assertions                                   | Viewport                                                                               | Interaction and reachability                                                                                                               |
| ---- | --------- | -------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| T024 | V131      | A083.01, A083.02                             | Configured viewport; no explicit setViewportSize                                       | Mocked USER, unavailable service; verify visible card and disabled booking.                                                                |
| T023 | V122–V130 | A082.01, A082.02                             | 390/1280/1920 × 0/1/2 packages, height 1000                                            | Mocked USER; enter packages; keep exact conditional card-width measurement.                                                                |
| T017 | V096–V097 | A060.01–A060.03, A061.01–A061.02             | 390/1280 × 900                                                                         | Mocked USER, detail and submission routes. Preserve width-specific specialist branch and retry. V098 reuses T024.                          |
| T016 | V090–V095 | A059.01–A059.06, A115                        | Original configured viewport                                                           | Mocked USER; pending/error/retry then local paging and filters. Existing predicates stay in their original order.                          |
| T026 | V140–V143 | A089, A090.01–A090.03, A091.01–A091.03       | 390/767/768/1440 independent supporting invocations                                    | Original management selection uses configured viewport and department/status fixtures. New status/delete/denial lanes start independently. |
| T021 | V113–V116 | A076, A077.01–A077.05, A078.01–A078.02, A120 | 390/767/768/1440 additions; original 1440/820/390 at both form and receipt, height 844 | Anonymous guest with fixture service and held retry. Preserve original nested loops; leave viewport additions independently reachable.     |

### T024 original expressions

Source: `apps/web/e2e/services/client.spec.ts:14–57`. Each expression runs in its original source order and under its original guard. For compound Playwright expressions, retain the call exactly as checked in. Record original and additional outcomes separately. If an original prerequisite fails, only its dependent checks become unreached.

```text
46 expect(booking).toBeDisabled()
47 expect(unavailable).toBeVisible()
48 expect(booking).toHaveAccessibleDescription( "Booking is temporarily unavailable", )
54 expect(booking).toBeEnabled()
55 expect(unavailable).toHaveCount(0)
```

### T023 original expressions

Source: `apps/web/e2e/services/client.spec.ts:60–147`. Each expression runs in its original source order and under its original guard. For compound Playwright expressions, retain the call exactly as checked in. Record original and additional outcomes separately. If an original prerequisite fails, only its dependent checks become unreached.

```text
112 expect(cards).toHaveCount(packageCount === 0 ? 1 : 3)
113 expect(cards.filter({ hasText: "Not offered" })).toHaveCount( packageCount === 0 ? 0 : 3 - packageCount, )
117 [packageCount > 0] expect( page.getByRole("button", { name: "Select Package 1" }), ).toHaveAttribute("aria-pressed", "true")
125 [packageCount === 1 && width >= 1280] expect(positions[1]).toBeLessThan(positions[0])
126 [packageCount === 1 && width >= 1280] expect(positions[0]).toBeLessThan(positions[2])
139 [const card of bounds] expect(card.width).toBeGreaterThanOrEqual(width >= 1280 ? 140 : 280)
140 [const card of bounds] expect(card.overflow).toBe(false)
```

### T017 original expressions

Source: `apps/web/e2e/services/client.spec.ts:149–686`. Each expression runs in its original source order and under its original guard. For compound Playwright expressions, retain the call exactly as checked in. Record original and additional outcomes separately. If an original prerequisite fails, only its dependent checks become unreached.

```text
248 expect( page.locator( "#app-sidebar, [data-portal-topbar], main[aria-label='Services catalog']", ), ).toHaveCount(3)
268 expect(page.getByRole("dialog")).toHaveCount(0)
269 expect( page.getByRole("heading", { name: "Social Media Management", exact: true, }), ).toBeVisible()
275 expect(page.getByRole("progressbar")).toHaveAttribute( "aria-valuenow", "2", )
279 expect(page.getByText("Recommended", { exact: true })).toBeVisible()
291 [width === 1280] expect(ratio).toBeCloseTo(0.25, 2)
293 expect( page.getByText("Retired package", { exact: true }), ).toHaveCount(0)
296 expect(page.getByText(/99,999/)).toHaveCount(0)
297 expect( page.getByRole("button", { name: "Continue to requirements" }), ).toBeEnabled()
303 expect(packageCards).toHaveCount(5)
304 expect( packageCards.filter({ has: page.getByRole("heading", { name: "Starter", exact: true }), }), ).not.toContainText("Dedicated specialist")
326 [const card of cardLayout] expect(Math.abs(card.width - cardLayout[0].width)).toBeLessThan(1)
329 [const card of firstRow] expect(Math.abs(card.buttonTop - firstRow[0].buttonTop)).toBeLessThan(1)
331 expect( page.getByRole("button", { name: "Select Starter", exact: true }), ).toHaveAttribute("aria-pressed", "true")
334 expect( page.getByRole("complementary", { name: "Request summary" }), ).toContainText("Starter")
337 expect(page.getByRole("status")).toContainText("₱2,500")
338 expect(page.getByRole("status")).toContainText("/ month")
342 expect( page.getByRole("button", { name: "Select Starter", exact: true }), ).toHaveAttribute("aria-pressed", "true")
348 expect(page.getByRole("status")).toContainText( "Pricing will be confirmed", )
351 expect( page.getByText("Consultation required", { exact: true }), ).toBeVisible()
357 expect( page.getByRole("heading", { name: "Share Your Requirements", exact: true, }), ).toBeVisible()
363 expect(page.getByRole("progressbar")).toHaveAttribute( "aria-valuenow", "3", )
367 expect( page.getByRole("complementary", { name: "Project context" }), ).toContainText("Custom plan")
370 expect( page.getByText("Brand guidelines", { exact: true }), ).toBeVisible()
380 expect(page.getByRole("main").getByRole("alert")).toHaveCount(3)
386 expect(page.getByRole("progressbar")).toHaveAttribute( "aria-valuenow", "3", )
390 expect(page.getByRole("main").getByRole("alert")).toHaveCount(3)
391 expect( page.getByRole("textbox", { name: "Project goals", exact: true }), ).toBeFocused()
408 expect(page.getByRole("main").getByRole("alert")).toHaveCount(0)
412 expect(page.getByRole("status")).toContainText( "Saved in this browser tab.", )
416 expect( page.getByRole("button", { name: "Select Custom plan", exact: true }), ).toHaveAttribute("aria-pressed", "true")
425 expect( page.getByRole("textbox", { name: "Project goals", exact: true }), ).toHaveValue("Increase awareness and generate qualified leads.")
428 expect( page.getByRole("textbox", { name: "Project requirements", exact: true, }), ).toHaveValue("Create a content calendar and 12 posts each month.")
434 expect( page.getByRole("textbox", { name: "Expected timeline", exact: true }), ).toHaveValue("Launch within six weeks, with a flexible start date.")
437 expect( page.getByRole("textbox", { name: /^Additional details/ }), ).toHaveValue( "Our audience is small business owners. Follow our existing brand colors.", )
442 expect( page.getByRole("complementary", { name: "Project context" }), ).toContainText("Starter")
448 expect(page.getByRole("status")).toHaveCount(0)
484 expect(page.getByRole("main").getByRole("alert")).toContainText( "couldn’t load", )
487 expect(submitRequest).toBeEnabled()
493 expect( page.getByRole("radio", { name: "Prefer Jamie Reyes" }), ).toHaveCount(0)
500 expect( page.getByRole("complementary", { name: "Project context", }), ).toContainText("Alex Santos")
505 expect( page.getByText( "The department confirms who will work on your request during review.", { exact: true, }, ), ).toBeVisible()
514 expect( page.getByRole("textbox", { name: "Project goals", exact: true }), ).toHaveValue("Grow our online community.")
517 expect( page.getByRole("radio", { name: "Prefer Alex Santos", exact: true }), ).toBeChecked()
523 expect(page.getByRole("status")).toHaveCount(0)
529 expect( page.getByText(/No specialists are currently listed/), ).toBeVisible()
532 expect( page.getByRole("button", { name: "Submit service request for review", exact: true, }), ).toBeDisabled()
542 expect( await page.evaluate( () => document.documentElement.scrollWidth <= window.innerWidth, ), ).toBe(true)
551 expect( page.getByRole("radio", { name: "Prefer Alex Santos", exact: true }), ).toBeVisible()
587 expect(page.getByRole("progressbar")).toHaveAttribute( "aria-valuemax", "3", )
591 expect(page.getByText("Step 3 of 3", { exact: true })).toBeVisible()
598 expect(page.getByRole("main").getByRole("alert")).toContainText( "Submission temporarily unavailable", )
607 await expect.poll(() => submissions.length).toBe(2)
608 expect( page.getByRole("button", { name: "Submitting request…", exact: true }), ).toBeDisabled()
611 expect( page.getByRole("button", { name: "Back to packages" }), ).toBeDisabled()
614 expect( page.getByRole("textbox", { name: "Project goals", exact: true }), ).toBeDisabled()
617 expect( page.getByRole("radio", { name: "Prefer Alex Santos", exact: true }), ).toBeDisabled()
620 expect(submissions[0].submissionKey).toBe(submissions[1].submissionKey)
621 expect(submissions[1]).toMatchObject({ serviceId: "social-service", packageId: "starter", preferredSpecialistId: width === 1280 ? "specialist-1" : null, goals: "Grow our online community.", requirements: "Create a content calendar and 12 posts each month.", expectedTimeline: "Launch within six weeks, with a flexible start date.", additionalDetails: "Our audience is small business owners. Follow our existing brand colors.", })
632 expect(submissions[1]).not.toHaveProperty("clientId")
634 expect( page .locator('[data-sileo-viewport][aria-live="polite"]') .getByText("Service request submitted for review", { exact: true }), ).toBeVisible()
639 expect( page.getByRole("heading", { name: "Request submitted", exact: true, }), ).toBeVisible()
645 expect(page.getByText("request-123", { exact: true })).toBeVisible()
646 expect(page.getByText("Pending", { exact: true })).toBeVisible()
657 [shellColors] expect(submittedColors).toEqual(shellColors)
659 expect( page.getByText(/Once they accept your request, you can discuss/), ).toBeVisible()
662 expect( page.getByText("Request not submitted", { exact: true }), ).toBeHidden()
665 expect( page.getByRole("button", { name: "Submit service request for review", exact: true, }), ).toHaveCount(0)
677 expect(page.getByRole("progressbar")).toHaveAttribute( "aria-valuenow", "1", )
681 expect( page.getByRole("button", { name: "Explore Social Media Management" }), ).toBeVisible()
```

### T016 original expressions

Source: `apps/web/e2e/services/client.spec.ts:687–2000`. Each expression runs in its original source order and under its original guard. For compound Playwright expressions, retain the call exactly as checked in. Record original and additional outcomes separately. If an original prerequisite fails, only its dependent checks become unreached.

```text
728 expect(page.getByRole("main").getByRole("alert")).toContainText( "Catalog temporarily unavailable", )
732 expect( page.getByRole("button", { name: /^Explore Catalog Service/ }), ).toHaveCount(8)
736 expect( page.getByRole("button", { name: /^Explore Catalog Service/ }), ).toHaveCount(2)
745 expect( page.getByRole("button", { name: "Page 1", exact: true }), ).toHaveAttribute("aria-current", "page")
748 expect( page.getByRole("button", { name: /^Explore Catalog Service/ }), ).toHaveCount(8)
754 expect( page.getByText("No services found", { exact: true }), ).toBeVisible()
757 expect( page.getByRole("button", { name: /^Explore Catalog Service/ }), ).toHaveCount(0)
763 expect( page.getByRole("button", { name: /^Explore Catalog Service/ }), ).toHaveCount(1)
766 expect( page.getByRole("button", { name: "Explore Catalog Service 3", exact: true, }), ).toBeVisible()
```

### T026 original expressions

Source: `apps/web/e2e/services/services-directory.spec.ts:61–121`. Each expression runs in its original source order and under its original guard. For compound Playwright expressions, retain the call exactly as checked in. Record original and additional outcomes separately. If an original prerequisite fails, only its dependent checks become unreached.

```text
82 expect(rows).toHaveCount(10)
83 expect(summary).toHaveText("Showing 1–10 of 12 services")
87 expect(rows).toHaveCount(2)
88 expect(summary).toHaveText("Showing 11–12 of 12 services")
92 expect(rows).toHaveCount(1)
93 expect(rows.first()).toContainText("Service 02")
94 expect(summary).toHaveText("Showing 1–1 of 1 services")
106 expect(rows).toHaveCount(2)
107 expect(summary).toHaveText("Showing 1–2 of 2 services")
108 expect(rows.nth(0)).toContainText("Service 12")
109 expect(rows.nth(1)).toContainText("Service 06")
110 expect( page.getByRole("row").filter({ hasText: "Service 12" }), ).toContainText("Design")
113 expect( page.getByRole("row").filter({ hasText: "Service 12" }), ).toContainText("Inactive")
118 expect(rows.nth(0)).toContainText("Service 06")
119 expect(rows.nth(1)).toContainText("Service 12")
```

### T021 original expressions

Source: `apps/web/e2e/landing-services.spec.ts:432–603`. Each expression runs in its original source order and under its original guard. For compound Playwright expressions, retain the call exactly as checked in. Record original and additional outcomes separately. If an original prerequisite fails, only its dependent checks become unreached.

```text
445 expect(body).toMatchObject({ fullName: "Alex Rivera III", email: "alex@example.com", agreed: true, termsAccepted: true, termsVersion: "1", website: "", })
467 expect(page).toHaveURL("/explore/services/test-service/inquire")
470 expect(back).toHaveAttribute("href", "/explore/services/test-service")
471 expect(back).toHaveCSS("color", "rgb(32, 63, 140)")
472 expect(back).toHaveCSS("border-top-width", "0px")
474 expect(page).toHaveURL("/explore/services/test-service")
476 expect(page.getByText("Selected service", { exact: false })).toHaveCSS( "border-inline-start-color", "rgb(47, 91, 255)", )
480 expect( page.getByRole("heading", { name: "Let's talk about your project." }), ).toBeVisible()
483 expect(page.getByLabel("Email")).toHaveAttribute( "placeholder", "you@example.com", )
489 [const width of [1440, 820, 390]] expect(page.getByLabel("Message")).toBeVisible()
490 [const width of [1440, 820, 390]] expect( await page.evaluate(() => document.documentElement.scrollWidth), ).toBeLessThanOrEqual(width)
496 expect(page.getByLabel("First name")).toBeFocused()
497 expect(page.getByLabel("First name")).toHaveCSS("outline-style", "none")
498 expect(page.getByLabel("First name")).toHaveCSS( "border-color", "rgb(180, 35, 24)", )
511 expect(submit).toHaveCSS("background-color", "rgb(32, 63, 140)")
512 expect( page.getByRole("link", { name: "Sign in to make a service request" }), ).toHaveCSS("color", "rgb(32, 63, 140)")
516 expect( form.getByRole("link", { name: "Terms of Use" }), ).toHaveAttribute("href", "/terms-of-use")
519 expect( form.getByRole("link", { name: "Privacy Policy" }), ).toHaveAttribute("href", "/privacy-policy")
523 expect( page.getByRole("alert").filter({ hasText: "Agree to the terms" }), ).toBeVisible()
526 expect(keys).toHaveLength(0)
531 expect( page.getByRole("alert").filter({ hasText: "Acknowledge that an inquiry does not confirm a booking.", }), ).toBeVisible()
536 expect(keys).toHaveLength(0)
543 expect( page.getByRole("alert").filter({ hasText: "Please try again." }), ).toBeVisible()
548 expect( page.getByRole("button", { name: "Sending inquiry…" }), ).toBeDisabled()
551 expect( page.getByRole("status").filter({ hasText: "Sending inquiry…" }), ).toHaveCount(1)
557 expect( page.getByRole("heading", { name: "Inquiry received" }), ).toBeFocused()
560 expect(page.getByText("INQ-inquiry-123", { exact: true })).toBeVisible()
561 expect( page.getByText("Keep this reference for future follow-ups with our team."), ).toBeVisible()
564 expect(page.getByText("Received", { exact: true })).toBeVisible()
565 expect(page.locator("body")).toHaveCSS("color-scheme", "light")
570 expect( page.getByRole("status").filter({ hasText: "Copied" }), ).toBeVisible()
573 expect(await page.evaluate(() => navigator.clipboard.readText())).toBe( "INQ-inquiry-123", )
576 expect(page.getByText("Copied", { exact: true })).toHaveCount(0)
577 expect(page.getByText("Test Service", { exact: true })).toBeVisible()
582 expect(returnLink).toHaveCSS("background-color", "rgb(32, 63, 140)")
585 [const width of [1440, 820, 390]] expect(returnLink).toBeVisible()
590 [const width of [1440, 820, 390]] expect(icon!.x + icon!.width).toBeLessThan(text!.x)
591 [const width of [1440, 820, 390]] expect( Math.abs(icon!.y + icon!.height / 2 - text!.y - text!.height / 2), ).toBeLessThan(2)
594 [const width of [1440, 820, 390]] expect( await page.evaluate(() => document.documentElement.scrollWidth), ).toBeLessThanOrEqual(width)
598 expect(keys).toEqual([keys[0], keys[0]])
599 expect(pageErrors).toEqual([])
601 expect(page).toHaveURL("/explore/services")
```

### Source hooks and per-iteration preservation

Client declarations call configureRegressionTest and are under the Client service requests describe group with a live-mode skip. Restore mocked USER session before navigation. T024 toggles bookingAvailable and reloads. Both unavailable and recovered assertions remain in V131 at the configured viewport. T023 keeps viewport height 1000 and fixture package count for each registration. T017 uses height 900, includes specialist interaction only where the original width permits it, and keeps its submission retry and polling assertion at line 607. T016 retains initial catalog route and retry request sequencing. T026 observes current admin-mode fixture status/department filters before sorting. T021 observes the isolated clipboard, form and receipt separately and never promotes one width's pass to another width.

| Retained nested iteration | Exact source checks | Observation                                                        |
| ------------------------- | ------------------- | ------------------------------------------------------------------ |
| T021 form at 1440×844     | 487–495             | Visible Message and original geometry condition                    |
| T021 form at 820×844      | 487–495             | Visible Message and original geometry condition                    |
| T021 form at 390×844      | 487–495             | Visible Message and original geometry condition                    |
| T021 receipt at 1440×844  | 583–597             | Visible return link, icon/text order and original alignment checks |
| T021 receipt at 820×844   | 583–597             | Visible return link, icon/text order and original alignment checks |
| T021 receipt at 390×844   | 583–597             | Visible return link, icon/text order and original alignment checks |

## Targeted closure preservation

The T021/T026 keyboard and responsive evidence is attached to the existing variants as independent lanes. All 148 original expressions across six declaration templates, original viewport loops, retained registrations and conditional specialist paths remain intact. T026's configured-viewport original sort expression is executed in its existing selection. The responsive card lanes do not use that clipped header as an actionable sort surface. T030 plans a new observer and does not borrow a passing result from PG-058.
