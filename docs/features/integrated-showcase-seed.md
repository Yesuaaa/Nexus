# Integrated payroll, attendance, and billing showcase

This fixture is for a separate, migrated PostgreSQL database named
`nexus_showcase`. Use an empty database for the first run. The seed creates
fictional employees and clients, linked invoices and offline payment records,
a Manila schedule and a full year of completed weekday time logs, and payroll runs through the
existing calculation and approval routes. Approved runs get published
payslips and local payout simulations. The payroll dashboard fixture also
leaves runs at draft, pending approval, and rejected stages for demonstration.
The normal admin creation flow adds a monthly payroll record for the reviewer.
Calculated runs therefore include 20 hourly staff plus the monthly reviewer.

From `apps/api` in PowerShell, supply the showcase connection in `DATABASE_URL`
(and `DIRECT_URL` if used), an application `JWT_SECRET`, and a strong,
demo-only `SHOWCASE_PASSWORD` through your local secret configuration. The
database URL must point to loopback and must name `nexus_showcase`.

```powershell
$env:NODE_ENV = "development"
$env:SHOWCASE_CONFIRM_TARGET = "nexus_showcase"
$env:PAYROLL_LOCAL_SIMULATOR = "true"
$env:PAYROLL_SIMULATOR_SKIP_PREMIUM_REVIEW = "false"
$env:PAYROLL_XENDIT_TEST_ENABLED = "false"
$env:WORKFLOW_XENDIT_TEST_ENABLED = "false"
$env:WORKFLOW_XENDIT_LIVE_ENABLED = "false"

node --import tsx prisma/seed/showcase-integrated.ts --dry-run
node --import tsx prisma/seed/showcase-integrated.ts --apply
```

The dry run checks the target and feature flags without connecting to the
database. The apply command verifies the database identity and checks for
unexpected accounts before writing. It does not run migrations. If a stage
fails, fix the reported prerequisite and rerun against the same fixture
database. Keep the same showcase password. Existing records from an unrelated
seed or tenant are outside this fixture's scope.

## Demo sign-ins

| Sign-in                                                        | Role                                            |
| -------------------------------------------------------------- | ----------------------------------------------- |
| `oversight@showcase.invalid`                                   | Superadmin                                      |
| `oversight.backup@showcase.invalid`                            | Second superadmin                               |
| `operations@showcase.invalid`                                  | Operations admin and payroll preparer           |
| `payroll.reviewer@showcase.invalid`                            | Independent payroll reviewer                    |
| `head@showcase.invalid`                                        | Showcase department head                        |
| `team1@showcase.invalid` through `team20@showcase.invalid`     | Staff with linked employee records              |
| `client1@showcase.invalid` through `client12@showcase.invalid` | Clients with linked billing and project records |

The seed creates all 37 sign-ins in the same run. They use the configured
demo-only `SHOWCASE_PASSWORD`. Successful apply output lists sign-in emails
and roles. Share the password privately with authorized demo users.

## Deployed demo

Point a separate demo deployment at its own showcase database. Run the seed as
a one-off job through a loopback-bound private database proxy or tunnel to that
database. Keep the seed's database confirmation and test flags above. Do not
point the seed or demo at a production tenant database. Restrict access to the
demo and store its passwords in deployment secrets.

The seed process uses the app's existing development-only simulator. A
production-mode demo API can read the persisted fixture records, but the
simulator actions stay disabled by the app's existing gate. A hosted demo
that needs interactive simulations must run as a private development-mode
deployment. Keep all Xendit modes disabled for the deployed demo.

## Local December 2026 demo

To seed December on a fresh, migrated `nexus_showcase_2026`, set both database URLs and `SHOWCASE_CONFIRM_TARGET` to that database. Use the same environment flags above and run:

```powershell
node --import tsx prisma/seed/showcase-integrated.ts --dry-run --december-2026
node --import tsx prisma/seed/showcase-integrated.ts --apply --december-2026
```

With the separate `nexus_showcase_2026` database already seeded, start its API
from the repo root. The launcher uses port 3003 and the demo web origin on
port 5175. It leaves the current database and parent shell settings alone.

```powershell
node apps/api/scripts/start-showcase-2026.mjs --simulator
```

Omit `--simulator` for production mode and add `--build` to recompile the API.
Switching modes may require signing in again. The launcher keeps Xendit
disabled in both modes and does not run the seed again.
