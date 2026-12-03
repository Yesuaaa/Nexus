import assert from "node:assert/strict"
import { setTimeout as delay } from "node:timers/promises"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  payrollActor,
  payrollRequest,
  payrollRows,
  payrollSnapshot,
} from "../../support/pg033-payroll.js"

test(
  "PG-033-F007-A003-T021 native decision contention and rollback",
  { timeout: 90_000 },
  async (t) => {
    const password = process.env.PAYROLL_POSTGRES_TEST_PASSWORD ?? ""
    assert.match(password, /^[a-f0-9]{32}$/)
    const expected = `postgresql://payroll_91b:${password}@127.0.0.1:55433/nexus_payroll_91b?sslmode=disable`
    assert.equal(
      process.env.DATABASE_URL === expected &&
        process.env.DIRECT_URL === expected &&
        process.env.PG033_NATIVE_OWNED === "1",
      true,
      "Native target did not match the owned launch contract",
    )
    const observer = new pg.Client({
      connectionString: expected,
      connectionTimeoutMillis: 3000,
      statement_timeout: 5000,
    })
    const locker = new pg.Client({
      connectionString: expected,
      connectionTimeoutMillis: 3000,
      statement_timeout: 5000,
    })
    const prisma = getPrisma()!
    try {
      for (const client of [observer, locker]) {
        await client.connect()
        const { rows } = await client.query<{
          db: string
          role: string
          pid: number
          version: string
        }>(
          "SELECT current_database() AS db, current_user AS role, pg_backend_pid() AS pid, current_setting('server_version') AS version",
        )
        assert.equal(rows[0]?.db, "nexus_payroll_91b")
        assert.equal(rows[0]?.role, "payroll_91b")
        t.diagnostic(
          `Native PostgreSQL ${rows[0]?.version}; verified connection PID ${rows[0]?.pid}`,
        )
      }
      const { server, origin } = await listen(createApp())
      t.after(() => closeServer(server))
      const preparer = await payrollActor(prisma, "preparer", "ADMIN")
      const reviewer = await payrollActor(prisma, "reviewer", "ADMIN")
      const other = await payrollActor(prisma, "second-reviewer", "ADMIN")
      const seed = await payrollRows(prisma, preparer.user.id, 2081)
      const overlap: {
        secondAction: "approve" | "reject"
        run: Awaited<ReturnType<typeof seed>>
        before: Awaited<ReturnType<typeof payrollSnapshot>>
        after: Awaited<ReturnType<typeof payrollSnapshot>>
        responses: Awaited<ReturnType<typeof payrollRequest>>[]
        waiters: number[]
      }[] = []
      for (const [index, secondAction] of ["approve", "reject"].entries()) {
        const run = await seed(index + 1)
        const before = await payrollSnapshot(prisma)
        await locker.query("BEGIN")
        let promises: ReturnType<typeof payrollRequest>[] = []
        let waiters: number[] = []
        try {
          const { rows: held } = await locker.query<{ pid: number }>(
            "SELECT pg_backend_pid() AS pid, pg_advisory_xact_lock(848225, hashtext($1))",
            [run.id],
          )
          promises = [
            payrollRequest(
              origin + "/api",
              reviewer.headers,
              `/runs/${run.id}/approve`,
              { calculationId: run.revision.id },
            ),
            payrollRequest(
              origin + "/api",
              other.headers,
              `/runs/${run.id}/${secondAction}`,
              {
                calculationId: run.revision.id,
                reason: "Synthetic rejection rationale",
              },
            ),
          ]
          for (const promise of promises) void promise.catch(() => {})
          const deadline = Date.now() + 5000
          while (Date.now() < deadline && waiters.length < 2) {
            const { rows } = await observer.query<{ pid: number }>(
              "SELECT DISTINCT activity.pid FROM pg_stat_activity activity JOIN pg_locks locks USING (pid) WHERE activity.datname = current_database() AND NOT locks.granted AND locks.locktype = 'advisory' AND $1::int = ANY(pg_blocking_pids(activity.pid))",
              [held[0]!.pid],
            )
            waiters = rows.map(({ pid }) => pid)
            if (waiters.length < 2) await delay(25)
          }
        } finally {
          await locker.query("ROLLBACK")
        }
        const responses = await Promise.all(promises)
        const after = await payrollSnapshot(prisma)
        assert.ok(secondAction === "approve" || secondAction === "reject")
        overlap.push({ secondAction, run, before, after, responses, waiters })
        t.diagnostic(
          `${secondAction} comparison: waiters ${waiters.join(", ")}; HTTP ${responses.map(({ status }) => status).join("/")}`,
        )
      }

      const rollback = await seed(3)
      const baseline = await payrollSnapshot(prisma)
      await observer.query(`CREATE FUNCTION pg033_fail_event() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW."calculationId" = 'pg033-run-03-revision-1' AND NEW.action::text = 'PAYROLL_APPROVED' THEN
          RAISE EXCEPTION 'PG-033 synthetic event failure';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER pg033_fail_event BEFORE INSERT ON "PayrollApprovalEvent"
      FOR EACH ROW EXECUTE FUNCTION pg033_fail_event();`)
      const attempt = () =>
        payrollRequest(
          origin + "/api",
          reviewer.headers,
          `/runs/${rollback.id}/approve`,
          { calculationId: rollback.revision.id },
        )
      let failed: Awaited<ReturnType<typeof payrollRequest>>
      let postFailure: Awaited<ReturnType<typeof payrollSnapshot>>
      try {
        failed = await attempt()
        postFailure = await payrollSnapshot(prisma)
      } finally {
        await observer.query(
          'DROP TRIGGER pg033_fail_event ON "PayrollApprovalEvent"; DROP FUNCTION pg033_fail_event()',
        )
      }
      const retried = await attempt()
      const postRetry = await payrollSnapshot(prisma)
      t.diagnostic(
        `Approved event insert failure HTTP ${failed.status}; retry ${retried.status}; paired snapshots collected`,
      )

      const pinned = await seed(4, {
        status: "CALCULATED",
        cutoff: "PG033 native snapshot",
      })
      await locker.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
      const qualified =
        'SELECT DISTINCT c."runId" FROM "PayrollApprovalEvent" e JOIN "PayrollRunCalculation" c ON c.id=e."calculationId" WHERE c."runId"=$1'
      const old = await locker.query(qualified, [pinned.id])
      const submit = await payrollRequest(
        origin + "/api",
        reviewer.headers,
        `/runs/${pinned.id}/submit`,
        { calculationId: pinned.revision.id },
      )
      const independent = await observer.query(qualified, [pinned.id])
      const held = await locker.query(qualified, [pinned.id])
      await locker.query("COMMIT")
      const fresh = await locker.query(qualified, [pinned.id])
      assert.equal(submit.status, 200)
      assert.deepEqual(
        [old.rowCount, independent.rowCount, held.rowCount, fresh.rowCount],
        [0, 1, 0, 1],
      )
      t.diagnostic(
        "Independent native snapshot: prior 0, independently committed 1, pinned 0, fresh 1; route batch interleave not instrumented",
      )

      function financialUnchanged(
        before: typeof baseline,
        after: typeof baseline,
      ) {
        for (const key of [
          "calculations",
          "items",
          "components",
          "payslips",
          "batches",
          "transfers",
        ] as const)
          assert.deepEqual(after[key], before[key])
      }
      for (const {
        secondAction,
        run,
        before,
        after,
        responses,
        waiters,
      } of overlap) {
        financialUnchanged(before, after)
        assert.deepEqual(
          after.runs.filter(({ id }) => id !== run.id),
          before.runs.filter(({ id }) => id !== run.id),
        )
        const added = after.events.filter(
          ({ calculationId, action }) =>
            calculationId === run.revision.id && action !== "PAYROLL_SUBMITTED",
        )
        assert.equal(added.length, 1)
        const winner = responses.findIndex(({ status }) => status === 200)
        const expectedAction =
          winner === 0 || secondAction === "approve"
            ? "PAYROLL_APPROVED"
            : "PAYROLL_REJECTED"
        const expectedActor = winner === 0 ? reviewer.user.id : other.user.id
        assert.equal(added[0]?.actorId, expectedActor)
        assert.equal(added[0]?.action, expectedAction)
        assert.equal(
          after.runs.find(({ id }) => id === run.id)?.status,
          expectedAction === "PAYROLL_APPROVED" ? "APPROVED" : "REJECTED",
        )
        const audit = after.audit.filter(
          ({ subjectId }) => subjectId === run.id,
        )
        assert.equal(audit.length, 1)
        assert.deepEqual(
          [
            audit[0]?.actorAccountId,
            audit[0]?.actorRoleAtTime,
            audit[0]?.action,
          ],
          [expectedActor, "ADMIN", expectedAction],
        )
        assert.equal(new Set(waiters).size, 2)
        assert.deepEqual(
          responses.map(({ status }) => status).sort(),
          [200, 409],
        )
        assert.deepEqual(responses.find(({ status }) => status === 409)?.json, {
          error: "This payroll action is unavailable in the current run status",
        })
      }
      assert.deepEqual(postFailure, baseline)
      financialUnchanged(baseline, postRetry)
      assert.equal(
        postRetry.events.filter(
          ({ calculationId, action }) =>
            calculationId === rollback.revision.id &&
            action === "PAYROLL_APPROVED",
        ).length,
        1,
      )
      assert.equal(
        postRetry.audit.filter(({ subjectId }) => subjectId === rollback.id)
          .length,
        1,
      )
      assert.deepEqual([failed.status, retried.status], [500, 200])
    } finally {
      await Promise.allSettled([locker.end(), observer.end()])
      await disconnectPrisma()
    }
  },
)
