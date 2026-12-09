# PG-061 Adversarial and Abuse Case Assessment

All future runtime invocations are **PLANNED — NOT EXECUTED**. Source inspection provides design evidence.

| Question                             | Hypotheses and cases          | Required observation                                                                         |
| ------------------------------------ | ----------------------------- | -------------------------------------------------------------------------------------------- |
| Q1 authorized misuse                 | H003–H006, H010–H013          | Global entitlement, local filtering, exact aggregate and no business write                   |
| Q2 authorization bypass              | H001–H004,H018                | Independent portal and API denials, no role inference from links                             |
| Q3 confidential inference            | H003–H007,H010–H012,H016,H019 | Exact authorized projection and exclusion from denied body, table and aggregates             |
| Q4 malformed, repeated or concurrent | H005–H006,H011–H013,H016–H021 | Ordered boundaries, error handling and deterministic transaction characterization            |
| Q5 failure and stale results         | H009,H016–H019,H021           | Initial unavailability, retained data, recovery, cancellation and positive obsolete delivery |
| Q6 organizational scope              | H001–H006,H012,H015,H018–H020 | Global administrative grants, separate staff/direct link boundaries and independent state    |

## H001 Portal admission

T001 / A001.01, A001.02, A001.03, A002.01, A002.02. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: anonymous, USER, STAFF, ADMIN without read, ADMIN with read, SUPERADMIN. Expected invariant: Anonymous with no token, USER, STAFF and ADMIN without services:read never render Service overview; admitted ADMIN with read and SUPERADMIN render it. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H002 Independent session and grant

T002 / A003, A004, A005. API observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: missing token, expired, disabled, deleted, USER, STAFF, ADMIN without grant, ADMIN read, SUPERADMIN. Expected invariant: GET /api/services returns 401 for missing, expired, disabled and deleted session actor; 403 for USER, STAFF and ADMIN without read; 200 for ADMIN explicit services:read and SUPERADMIN. Priority high. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H003 Global catalog scope

T003 / A006, A007, A008. API observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: ADMIN read, SUPERADMIN, query parameter. Expected invariant: Eligible management actors receive exact global active and inactive service IDs including unrelated department and no-head service; query parameters do not narrow this list; no headship or client ownership required. Priority high. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H004 Wire projection

T004 / A009.01, A009.02, A009.03, A010.01, A010.02, A011. API observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: local image, null image, private price, inactive package, unrelated department. Expected invariant: Expect raw imagePath absent, derived imageUrl present and department objects limited to id,name,code,color; preserve complete pricing template and packages including inactive and non-public pricing for admitted management reader; no member/session data in payload. Priority high. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H005 Server ordering

T005 / A012, A013.01, A013.02. API observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: distinct dates, shared date, package order, department order. Expected invariant: First compare exact rows ordered createdAt DESC and name ASC on shared timestamp; independently compare package display order then name and department name order. Priority high. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H006 Read-only protected state

T006 / A014, A015, A016. API observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: authorized stale session, authorized fresh session, denied role. Expected invariant: Snapshot complete owned table populations before request and independently after; all domain rows equal; allow known Session.lastActiveAt-only touch on stale session. Priority high. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H007 Retained global metrics and filters

T007 / A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: ADMIN desktop, ADMIN 390, ADMIN 1280 restored, SUPERADMIN desktop. Expected invariant: Preserve original role selections and guarded screenshots; verify scoped card values 12,18,10/12 and readiness 83%; after combined filters global cards and global footer remain unchanged. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H008 Retained empty catalog

T008 / A020.01, A020.02, A020.03. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: ADMIN empty. Expected invariant: Original empty selection displays 0%, No packages configured yet. and No services yet. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H009 Retained initial failure and retry

T009 / A021.01, A021.02, A022.01, A022.02, A022.03. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: 503, successful retry. Expected invariant: Preserve 503 branch and 10/12 retry; verify unavailable readiness/distribution/requirements and no fabricated count or footer until successful recovery. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H010 Numerical mixed catalog

T010 / A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: mixed catalog, inactive package, private template, template plus packages. Expected invariant: Using fixture N, verify six total, two inactive, nine packages, four priced, 67% readiness, two remaining and independent footer totals; price eligibility is presence of template or any package. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H011 Distribution and labels

T011 / A025, A026.01, A026.02, A027.01, A027.02, A027.03, A027.04. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: three bars, six eligible, multiple models, one model, template only, no configuration. Expected invariant: Using fixture N compare ordered bars A,C,B with 4,3,2 packages; separate fixture ranks six qualifying records and truncates to five with name tie-break; multiple models label takes precedence, then package model, then template, then Not configured. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H012 Department and search contract

T012 / A028.01, A028.02, A029.01, A029.02, A029.03, A029.04, A029.05. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: same ID reused, different departments, case and trim, description-only token, configured, unconfigured, no match. Expected invariant: Deduplicate options by department ID and sort labels then ID; table matches service name only, trim and case fold input, intersect department and configured/unconfigured controls. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H013 Local ordering and pagination

T013 / A030, A031.01, A031.02, A032, A033, A034. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: 11 rows, page 2, filter reset, clear, single page. Expected invariant: Check active first then name on unsorted fixture; with 11 visible rows verify 1–10 and 11–11 and exact IDs; filtering resets page; reset clears filters; verify no additional catalog request caused by local controls. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H014 Requirement marks and responsive table

T014 / A035.01, A035.02, A036.01, A036.02, A036.03, A037.01, A037.02, A038. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: 390, 639, 640, 1440. Expected invariant: Measure viewport and document width; at 390 and 639 show condensed package/pricing/department line and short visuals, retain accessible full headings; 640 and 1440 expose separate cells; flags give Required/Not required text. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H015 Keyboard filters and handoff

T015 / A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: 390, 1440. Expected invariant: From natural Tab order verify filter names, visible options, select by keyboard, Escape restores trigger; reset is conditional; Manage services Enter navigates to /services and unmounts overview; no descendant mutation controls. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H016 Transport cancellation and stale data

T016 / A043.01, A043.02, A044.01, A044.02, A044.03, A045.01, A045.02. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: transport abort, obsolete success, obsolete failure, actor replacement. Expected invariant: Use real held local synthetic GET to observe actual abort on unmount; separate signal-ignoring mock must positively deliver old JSON on data-change refresh and prove only current data surfaces; change actor via portal remount and compare separate snapshots. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H017 Retained-data refresh

T017 / A046, A047, A048.01, A048.02, A049. Browser observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: pending, failed refresh, recovered refresh. Expected invariant: Emit actual supported data-change event after valid catalog; hold new response and verify old scope while pending; error preserves prior data with alert; Try again applies new fixture exactly. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H018 Genuine rewrite

T018 / A050, A051.01, A051.02, A052.01, A052.02, A052.03, A053. Rewrite observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: ADMIN read, USER redirect, USER direct API, anonymous direct API. Expected invariant: Use Chromium with synthetic admitted management session through Next rewrite to Express PGlite; verify exact 2-row scope and independent before/after; separate USER portal redirect and direct GET denial; save browser/Express correlated receipts. Priority high. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H019 Catalog relation consistency characterization

T019 / A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02. Native observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: commit, rollback. Expected invariant: Observe unmodified Prisma findMany root and relation SQL, transactions and exact row/projection outcomes across independent writer commit and rollback; protect unrelated state and do not require an undocumented snapshot. Priority high. Existing evidence is limited to the baseline and source projection. Residual risk: a scoped invariant can fail independently of sibling assertions.

## H020 Normative mixed snapshot

T020 / A056, A057. Contract observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: policy. Expected invariant: Current service catalog repository declares no explicit transaction/isolation contract; product owner must decide whether a joined view must be coherent across related reads before a mandatory mixed-snapshot failure oracle is set. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: undecided behavior remains contract-deferred.

## H021 Malformed success

T021 / A058, A059. Contract observer. Actor and entry point follow the portal route or management API fixture in the specification. Controlled conditions: policy. Expected invariant: Client currently forwards typed services without runtime schema validation; decide whether malformed success yields safe error, empty data or session handling. Priority normal. Existing evidence is limited to the baseline and source projection. Residual risk: undecided behavior remains contract-deferred.

H014–H016 now use independent visible geometry, exact trigger restoration, real transport cancellation and positive obsolete completion evidence. H019 uses actual pool/client dispatch and independent native write observations. Scope and Q1–Q6 mappings are preserved.
