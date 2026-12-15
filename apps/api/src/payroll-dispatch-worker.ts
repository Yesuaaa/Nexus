import "./load-env.js"
import { setTimeout as delay } from "node:timers/promises"
import { disconnectPrisma, getPrisma } from "./lib/db.js"
import {
  payrollNewDispatchPaused,
  payrollXenditConfig,
  processNextPayrollWebhook,
  sendPayrollAttempt,
} from "./features/payroll/payroll-xendit-payout.js"

async function run() {
  const config = payrollXenditConfig()
  const db = getPrisma()
  if (!config || !db)
    throw new Error("Payroll test configuration and database are required")
  if (!process.env.PAYROLL_XENDIT_TEST_BUSINESS_ID?.trim())
    throw new Error("Payroll Xendit test business configuration is required")
  let stopping = false
  const stop = () => {
    stopping = true
  }
  process.once("SIGINT", stop)
  process.once("SIGTERM", stop)
  try {
    while (!stopping) {
      await processNextPayrollWebhook().catch(() => {
        console.error("Payroll webhook processing will be retried")
      })
      const [attempt] = await db.$queryRaw<{ id: string }[]>`
        SELECT id FROM "PayrollXenditAttempt"
        WHERE "providerId" IS NULL AND "status" = 'SUBMITTING'
          AND (NOT ${payrollNewDispatchPaused()} OR "firstDispatchAt" IS NOT NULL)
          AND "nextDispatchAt" <= clock_timestamp()
          AND ("claimExpiresAt" IS NULL OR "claimExpiresAt" <= clock_timestamp())
          AND ("firstDispatchAt" IS NULL OR
               "firstDispatchAt" > clock_timestamp() - interval '15 minutes')
        ORDER BY "nextDispatchAt", id LIMIT 1
      `
      if (attempt) {
        try {
          await sendPayrollAttempt(config, attempt.id)
        } catch {
          await db.$executeRaw`
            UPDATE "PayrollXenditAttempt"
            SET "nextDispatchAt" = clock_timestamp() + interval '30 seconds'
            WHERE id = ${attempt.id}::uuid AND "providerId" IS NULL AND "claimToken" IS NULL
          `
        }
      }
      if (!stopping) await delay(1000)
    }
  } finally {
    await disconnectPrisma()
  }
}

void run().catch(() => {
  console.error("Payroll test dispatch worker stopped")
  process.exitCode = 1
})
