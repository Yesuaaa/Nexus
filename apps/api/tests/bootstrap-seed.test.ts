import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import { verifyPassword } from "../src/features/auth/auth.password.js"
import { startPgliteDatabase } from "./support/pglite-app.js"

const run = promisify(execFile)
const seed = fileURLToPath(new URL("../prisma/seed/seed.js", import.meta.url))

test("the seed creates only one Superadmin and preserves it on reruns", async (t) => {
  const { prisma } = await startPgliteDatabase(t)
  const email = "bootstrap@example.com"
  const password = "BootstrapFixture!47"
  const departments = await prisma.department.count()
  const services = await prisma.service.count()
  const employees = await prisma.employee.count()
  const env = {
    ...process.env,
    BOOTSTRAP_EMAIL: email,
    BOOTSTRAP_PASSWORD: password,
  }

  await run(process.execPath, [seed], { env, timeout: 15_000 })
  const accounts = await prisma.user.findMany({
    select: { email: true, role: true, passwordHash: true },
  })
  assert.equal(accounts.length, 1)
  const [account] = accounts
  assert.equal(account.email, email)
  assert.equal(account.role, "SUPERADMIN")
  assert.ok(await verifyPassword(password, account.passwordHash))
  assert.equal(await prisma.department.count(), departments)
  assert.equal(await prisma.service.count(), services)
  assert.equal(await prisma.employee.count(), employees)

  await run(process.execPath, [seed], {
    env: {
      ...env,
      BOOTSTRAP_EMAIL: "other@example.com",
      BOOTSTRAP_PASSWORD: "",
    },
    timeout: 15_000,
  })
  assert.deepEqual(
    await prisma.user.findMany({
      select: { email: true, role: true, passwordHash: true },
    }),
    accounts,
  )
})
