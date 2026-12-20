# Performance and recovery design

All profiles disabled pending release of the application lab. These are proposed safety ceilings, not service objectives. Record hardware, Docker limits, commit, image digests, row counts, cold/warm state and UTC. Use one profile at a time. Limit web to 2 CPUs and 2 GiB, API to 1 CPU and 1 GiB, DB to 1 CPU and 512 MiB, observer to 1 CPU and 1 GiB. Require an independent deadline and aggregate rate limiter before load.

- P1. Three fresh and three warm Chromium renders of /login, then synthetic /staff-workload separately. One browser, one navigation per 30 seconds, 30 second timeout, 10 minute total. Record LCP, CLS, TBT, bytes and failed resources with median and range. No field INP inference from Lighthouse.
- P2. One local health GET per second for five seconds, one worker, no redirects or retries. Require five 200s and expected schema. Then separately approve a bounded read baseline on the same fixed published fixture at 1 request/s for 60 seconds. Save count, errors, median, p95 and pool pressure. Suppress tail conclusions for small samples.
- P3. Disabled proposals for separate runs. Step from 1 to 2 requests/s over 30 seconds, spike to 3 for five seconds, or sustain 1 for 300 seconds. At most three workers, 300 requests and 330 seconds per run including recovery. Require baseline recovery within 30 seconds. These low ceilings may never measure capacity.
- P4. Two synthetic sessions maximum, one transaction each, 3 second statement and 1 second lock limits. Compare serial and paired approved fixture operations, owner readback, row counts, totals, conflicts and rollback. Collect pg_stat_statements deltas for calls, execution time and blocks by opaque query ID only. No plan text or statistics resets on shared systems.
- R1. One approved application process restart with database retained. Observe one readiness check per second for at most 30 seconds. Compare pre/post marker, session contract and committed state. In-memory lab destruction cannot demonstrate backup recovery.

Abort on first incorrect response, dropped iteration, 10 seconds over 80% CPU quota or memory limit utilization, unexpected connection, missing monitor or unexpected write. Report raw sample counts, confidence limits and comparable median deltas. Set acceptance budgets with owners after baseline. No performance claims from SEC-01.

## Execution hold

The previous k6 environment switch has been removed. scripts/sec01/smoke.js now throws without importing HTTP or resolving a target. The previous proposal is preserved only in checkpoint-01.json. No P1–P4 or R1 profile is executable through this runner. The Windows k6 identity and Chromium path observations do not establish Linux observer readiness. Recheck the [admission gate](QA_LAB_SETUP.md) and obtain separate approval before implementing any executable profile.

## Bounded verification profile · 3b197ed4

Owner authorization permits only the following new smoke checks through the revision-bound lab runner. Keep the standalone interlock closed. Check approved branch, tree, immutable images, live DB marker, isolation and resource ownership before each stage. Stop on drift, any failed assertion, unexpected status or timeout. No stress or scanner admission.

- Session regression uses one isolated context at a time, one second between journeys, 300 ms delay before each scripted API call and a 60 second worker deadline. Navigation asset fan-out stays within the local web origin.
- P2 smoke uses the verified k6 image in the network-disabled observer namespace. Five sequential GETs to the Next.js health rewrite, one VU, at least one second between starts, no redirects, 1 second request timeout, 12 second scenario deadline, 1 CPU and 512 MiB. Require HTTP 200 and expected status. Retain minimum, median and maximum only. This run cannot establish capacity.
- P4 and rollback smoke use two native sessions against a dedicated counter and the verified cluster. One transaction per session, 1 second lock limit, 3 second statement timeout, one rollback and one commit. Require independent owner readback of exactly one persisted increment and unchanged protected state. No production data, provider workflows, application fault injection or increased load.

## Functional profile 9476091c

The bounded frontend-lab lane allows one Chromium process and navigation at a time with one second of rest after each measurement. Two independent cold profiles per route and viewport, 40 navigations maximum, 60 second process limit per sample and 810 second admission deadline. Container fail-safe limits are 900 seconds for PostgreSQL, 880 for API, 860 for web and 840 for observer. Same CPU, memory, network and owner restrictions as session regression. Only synthetic sessions. Abort on scope or identity drift. Client-side resource loading is local. No capacity test or parallel user load.

The workflow-lab lane uses one active client, at most 10 measured reads per workflow, paced at 250 ms or longer, fixed local routes only, 4 second HTTP timeout, no redirects, no retries except a bounded recovery check. Restrict fault injection to a disposable API restart with DB retained. No host or external action.

## Recorded scope and reproduction at 9476091c

From the designated branch and current pinned application inputs use `node scripts/sec01/stack.mjs` with exactly one lane below. Review inventory before and after. Each invocation provisions its own labeled PostgreSQL and services, rechecks isolation and removes only owned resources. The QA changes in this workspace are required. No host target arguments, scanner or multi-user load admission.

- `matrix-lab` performs the ten-persona reads at 300 ms spacing. Its bounded DB fault sets qa_app NOLOGIN only in the verified disposable cluster, waits up to 16 one-second intervals for idle connections to drain and restores LOGIN in finally.
- `workflow-lab` uses eight reads per route, five representative SQL plans, two transaction clients and one restart. Stop both non-browser lanes by the 210 s stage deadline. [API](PERF02_API_BENCHMARK.md) and [database](PERF04_DATABASE_BENCHMARK.md) give exact data sizes.
- `frontend-lab` targets all ten page and actor combinations. If the 810 s deadline is insufficient, preserve partial results. The fixed `frontend-resume` subset starts at Settings mobile and `frontend-attendance` is limited to four check-in navigations. Both have the same isolation and per-run ceilings. Do not count duplicate measurements. [Frontend results](PERF01_FRONTEND_BENCHMARK.md).

The saved runner adds explicit completeness checks for matrix, response and frontend records. Earlier exits alone did not guarantee every requested variant ran. Reconciliation uses individual results. The entry route /attendance redirected, so future frontend lanes use /attendance/check-ins directly. The harness now fails on any unverified sample. The complete revised runner was not re-executed end-to-end.

## Closure profile at 3d338351

On the pinned synthetic benchmark lane, independently check five queries and record plans using the dedicated role. Require live admission and protected history agreement before and after each stage. Stage 1 runs six GETs on each of ten business paths with a 350 ms pause before each. Stage 2 requires all 60 correct responses, stable state, readiness and C1 and C2 identities. Only then allow six pairs of simultaneous C1 and C2 paginated reads, separated by 700 ms. Maximum two clients, four starts per rolling second, one 40 s worker per stage, 4 s request timeout. No stress, endurance or retry traffic. Stop on any status or predicate mismatch, scope or identity drift, 95% sampled CPU, 90% memory, 25 app connections or failed restoration. Retain prior hard container ceilings. Do not promote a partial stage.

### Reproduction and evidence interpretation

Use the authorized branch with the supplied QA changes and pinned 3d338351 application inputs. Check scripts/sec01/inventory.ps1 before and after. Run `node scripts/sec01/stack.mjs` with one named lane at a time. The script provisions the isolated stack, deploys all 197 migrations, checks ownership, admits only fixed actions and removes labeled resources. No new local services or external credentials.

- closure uses populated.sql with the standard read fixtures. It covers individual workflow and attendance reads, account restrictions and session lifecycle. The earlier combined pilot's overtime checks now live only in contracts.
- contracts loads fixture-access.sql for the dedicated role, then exercises approval sequencing and replay. relationships adds relationships.sql to populated.sql for one project allocation, an owner thread, role transitions and request cancellation.
- benchmark uses the same scoped read policies, benchmark.mjs plans and monitoring, and series.cjs with fixed observer paths. The stage limits above apply. One performance profile runs per stack. Independent functional and quality jobs shared the host during portions of the UI observations.
- populated-ui measures two fresh navigations for each viewport on the three priority routes. populated-attendance restricts that to attendance. populated-third adds iteration three for all six combinations. None writes a browser profile to the host.

The final files separate diagnostics from normal cases and enforce nonzero exit for future predicate mismatches. Diagnostic logging was removed. The final refactoring received static checks. Execution evidence relates to the recorded runs, without an additional full rerun of already verified variants.
