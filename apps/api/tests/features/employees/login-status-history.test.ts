import assert from "node:assert/strict"
import { test } from "node:test"
import type { Role } from "../../../src/generated/prisma/client.js"
import { hashPassword } from "../../../src/features/auth/auth.password.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "employee login status changes record one STATUS_CHANGED event and revoke sessions after the lock",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, db, base } = await startPgliteApp(t)
    const passwordHash = await hashPassword("LoginStatus123!")
    const account = (id: string, role: Role) =>
      prisma.user.create({
        data: {
          id,
          role,
          email: `${id}@login-status.test`,
          fullName: "Login Status Account",
          passwordHash,
        },
      })
    const { token } = await issueSession(await account("hr-admin", "ADMIN"))
    await account("linked-staff", "STAFF")
    await prisma.employee.create({
      data: {
        id: "linked-staff-hr",
        employeeId: "EXP-LINKED",
        fullName: "Linked Staff",
        userId: "linked-staff",
      },
    })
    await account("profile-less-staff", "STAFF")

    // Records the isolation level of every statement that deletes sessions.
    // PGlite has one connection, so a login committing while deactivation
    // waits for the Employee lock cannot be staged. Under ReadCommitted the
    // revoking DELETE takes a fresh snapshot after the locks and sees such a
    // session; under Serializable it reuses the first read's snapshot and
    // would leave the session behind.
    await db.exec(`
      CREATE TABLE qa_session_revocation (isolation text NOT NULL);
      CREATE FUNCTION qa_record_session_revocation() RETURNS trigger
      LANGUAGE plpgsql AS $$ BEGIN
        INSERT INTO qa_session_revocation
        VALUES (current_setting('transaction_isolation'));
        RETURN NULL;
      END $$;
      CREATE TRIGGER qa_record_session_revocation
      BEFORE DELETE ON "Session" FOR EACH STATEMENT
      EXECUTE FUNCTION qa_record_session_revocation();
    `)
    const revocations = async () =>
      (
        await db.query<{ isolation: string }>(
          "SELECT isolation FROM qa_session_revocation",
        )
      ).rows.map(({ isolation }) => isolation)

    const setLogin = (directoryId: string, isActive: boolean) =>
      fetch(
        `${base}/employees/${encodeURIComponent(directoryId)}/account/status`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ isActive }),
        },
      )
    const statusEvents = (subjectAccountId: string) =>
      prisma.accountManagementChange.findMany({
        where: { subjectAccountId, action: "STATUS_CHANGED" },
        orderBy: { createdAt: "asc" },
        select: { origin: true, changedFields: true, changes: true },
      })

    for (const [directoryId, accountId] of [
      ["linked-staff-hr", "linked-staff"],
      ["account:profile-less-staff", "profile-less-staff"],
    ] as const) {
      await issueSession(
        await prisma.user.findUniqueOrThrow({ where: { id: accountId } }),
      )
      await db.exec("DELETE FROM qa_session_revocation")

      assert.equal((await setLogin(directoryId, false)).status, 204)
      assert.deepEqual(await statusEvents(accountId), [
        {
          origin: "EMPLOYEE_MANAGEMENT",
          changedFields: ["isActive"],
          changes: {
            isActive: { before: true, after: false },
            sessionsRevoked: true,
          },
        },
      ])
      assert.equal(
        await prisma.session.count({ where: { userId: accountId } }),
        0,
      )
      const isolations = await revocations()
      assert.ok(isolations.length > 0, directoryId)
      assert.deepEqual(
        [...new Set(isolations)],
        ["read committed"],
        `${directoryId} revoked sessions under ${isolations.join(", ")}`,
      )

      // Disabling an already disabled login still revokes sessions once.
      assert.equal((await setLogin(directoryId, false)).status, 204)
      const repeated = await statusEvents(accountId)
      assert.equal(repeated.length, 2)
      assert.deepEqual(repeated[1], {
        origin: "EMPLOYEE_MANAGEMENT",
        changedFields: [],
        changes: { sessionsRevoked: true },
      })

      assert.equal((await setLogin(directoryId, true)).status, 204)
      const enabled = await statusEvents(accountId)
      assert.equal(enabled.length, 3)
      assert.deepEqual(enabled[2], {
        origin: "EMPLOYEE_MANAGEMENT",
        changedFields: ["isActive"],
        changes: {
          isActive: { before: false, after: true },
          sessionsRevoked: false,
        },
      })

      // Enabling an enabled login changes nothing and records nothing.
      assert.equal((await setLogin(directoryId, true)).status, 204)
      assert.equal((await statusEvents(accountId)).length, 3)
    }
    assert.equal(
      (
        await prisma.employee.findUniqueOrThrow({
          where: { id: "linked-staff-hr" },
        })
      ).status,
      "ACTIVE",
    )
  },
)
