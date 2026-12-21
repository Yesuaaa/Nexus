# Environment setup

Use the repository root on Windows with Node 24, workspace dependencies, Git, Docker Desktop Linux containers and the pinned image cache. Confirm the branch and revision with `git status -sb` and `git rev-parse HEAD`. Run `node scripts/sec01/stack.mjs qa-ready` without target arguments or Docker overrides. Missing images fail closed. On a new host import matching verified offline images and compare full IDs before execution.

The cached API, web and migration images carry build revision 38c70b00a20924e01cb4d81001cccb5386acbb13. The only excluded build diff is apps/api/tests/service-verification.test.ts. Dirty application inputs or lock changes fail admission. For another revision review build inputs, update qaRevision and regenerate image pins if inputs changed. Never substitute a moving tag.

The stack creates a unique isolated internal bridge with PostgreSQL listening on loopback, an independently checked cluster ID, database sec01, role qa_app and run marker. It migrates before seeding, checks integrations and email settings and shares a read-only Unix socket endpoint with the network-disabled observer. Only Next.js on observer loopback port 5173 is forwarded. API and database ports must be unreachable there. No host listeners. Require unchanged non-loopback counters, protected rows and successful log checks.

Each primary container gets one CPU, 256 PIDs and 768–2048 MiB. Timed commands bound stack life. The runner checks run labels, removes its own containers, socket volume and network and checks all three inventories. After interruption inspect only resources with the printed converyn.run label and confirm exact IDs and names before individual cleanup. Never prune.
