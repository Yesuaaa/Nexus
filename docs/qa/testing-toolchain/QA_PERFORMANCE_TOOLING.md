# Performance profiles

In scripts/qa/ready.mjs the shared profile runs Lighthouse on /login with desktop and mobile emulation and provided throttling. Require positive LCP under 30 seconds, correct final path and no external requests. These are functional guardrails. A single observation cannot set an application budget.

The k6 phase uses only /api/health through the web proxy with 1, 2 and 1 virtual users for baseline, small concurrent work and return to baseline. Each phase requires four responses, status 200, JSON status ok, no redirect, zero errors and p95 below 1 second. Each request has 2 seconds, each phase 12 seconds and no grace period. Abort on invalid response. Workers are limited to 512 MiB, one CPU and 128 PIDs. Check memory under 95% of each primary limit at sampling points, positive database call delta and under 5 seconds aggregate execution time for the observed window.

Edit the reviewed limits object for future budgets. Keep workload and endpoint changes separately reviewed. Module profiles supply navigation and workload shapes. Business-specific API assertions still need fixtures and expected results. No saturation, outage injection, endurance or capacity conclusions.
