# PG-061 Existing Test Baseline

All future runtime invocations are **PLANNED — NOT EXECUTED**. Source inspection provides design evidence.

`apps/web/e2e/services/service-overview.spec.ts:8–51` establishes regression hooks and a mock with 12 services, 18 packages, 10 priced and two departments. Existing package objects are ID-only casts. Preserve that fixture and use fully typed synthetic records for independent pricing label lanes. The role loop at line 53 registers ADMIN and SUPERADMIN separately. Both cover heading, link, global card numbers, 83% meter, five distribution bars, first two labels, page 2, search reset and pricing/department intersection. ADMIN alone takes desktop screenshot, sets 390×844, verifies document no overflow and takes mobile screenshot, then restores 1280×720 before further interactions. Preserve that exact conditional sequence.

The empty test registers once and retains its three observations. The error/retry test registers once with an independently changed route reply. New additive assertions attach to these existing selections. The retained commands must keep configureRegressionTest hooks, request mocks, widths and screenshots. No nested runner child was found in this spec. PG-060 service API tests are sibling evidence for shared permissions and legal data, with distinct overview requirements and no carried-forward pass credit.

21 unique cases, 19 implementable (5 API, 12 mocked Chromium, 1 genuine rewrite and 1 native), 16 new, two additive, one existing-sufficient and two contract-deferred. 20 planned selections (16 new and four retained). 114 scored entries (104 mandatory primary, 6 mandatory supporting and four deferred), 78 runtime variant entries and two deferred. 106 coverage mappings, 80 edge entries and 21 hypotheses.

| Case | Disposition | Layer    |
| ---- | ----------- | -------- |
| T001 | new         | Browser  |
| T002 | new         | API      |
| T003 | new         | API      |
| T004 | new         | API      |
| T005 | new         | API      |
| T006 | new         | API      |
| T007 | add         | Browser  |
| T008 | keep        | Browser  |
| T009 | add         | Browser  |
| T010 | new         | Browser  |
| T011 | new         | Browser  |
| T012 | new         | Browser  |
| T013 | new         | Browser  |
| T014 | new         | Browser  |
| T015 | new         | Browser  |
| T016 | new         | Browser  |
| T017 | new         | Browser  |
| T018 | new         | Rewrite  |
| T019 | new         | Native   |
| T020 | defer       | Contract |
| T021 | defer       | Contract |

## Retained iteration and original expression crosswalk

| Iteration     | Original source range and expressions                                                                                                                              | Guard and evidence                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| V031 and V034 | service-overview.spec.ts:53–99, title/href; figures contain 12, 18 and 10 / 12; readiness contains 83%; five bars and first two aria-labels                        | ADMIN default and SUPERADMIN default each run these original predicates; capture scoped locators and values independently |
| V032          | service-overview.spec.ts:91–112, desktop screenshot, setViewportSize 390×844, document.scrollWidth <= document.clientWidth, mobile screenshot and restore 1280×720 | ADMIN-only branch; keep screenshots distinct, runtime exact ranges from original source                                   |
| V033 and V034 | service-overview.spec.ts:113–134, page ranges 1–10, 11–12, 1–1, 1–10 of 10 and 1–6 of 6; figures still 10 / 12, reset and both option clicks                       | ADMIN restored 1280 and SUPERADMIN default; footer preservation addition observes same reached table filters              |
| V035          | empty test, literal 0%, No packages configured yet. and No services yet                                                                                            | ADMIN empty fixture; three independent original predicates                                                                |
| V036 and V037 | error/retry test, route result 503 then catalog JSON, Data unavailable and 10 / 12 after Try again                                                                 | Preserve original route closure and click, separately archive initial and recovered outcomes                              |

These rows refer to the original stored expressions and not replacements. configureRegressionTest registration, before/after page-error observers, reduced-motion setting, restoreSession fixtures and both screenshot guards remain intact. One role-loop template expands to two primary runner selections, two other templates expand one each. No nested declaration is added by these lanes.
