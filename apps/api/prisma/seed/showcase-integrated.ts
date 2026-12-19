import "dotenv/config"
import {
  assertShowcasePassword,
  assertShowcaseTarget,
} from "../demo-seed/showcase-plan.js"

async function main() {
  const mode = process.argv[2] ?? "--dry-run"
  const december2026 = process.argv[3] === "--december-2026"
  if (
    !["--dry-run", "--apply"].includes(mode) ||
    process.argv.length > (december2026 ? 4 : 3)
  )
    throw new Error(
      "Choose --dry-run or --apply, optionally followed by --december-2026",
    )
  const database = december2026 ? "nexus_showcase_2026" : "nexus_showcase"
  const target = assertShowcaseTarget(process.env, ["/" + database])
  if (process.env.SHOWCASE_CONFIRM_TARGET !== target.database)
    throw new Error(
      "Set SHOWCASE_CONFIRM_TARGET to the exact local database name",
    )
  if (
    process.env.PAYROLL_LOCAL_SIMULATOR !== "true" ||
    [
      "PAYROLL_XENDIT_TEST_ENABLED",
      "WORKFLOW_XENDIT_TEST_ENABLED",
      "WORKFLOW_XENDIT_LIVE_ENABLED",
      "PAYROLL_SIMULATOR_SKIP_PREMIUM_REVIEW",
    ].some((flag) => process.env[flag] === "true")
  )
    throw new Error(
      "Enable the local payroll simulator and disable all Xendit modes for this fixture",
    )

  if (mode === "--dry-run") {
    console.log(
      JSON.stringify({
        database: target.database,
        stages: [
          "demo sign-ins and linked staff and client accounts",
          "fictional billing records",
          "Manila attendance",
          "payroll approvals and payslips",
          "local payout simulations",
        ],
      }),
    )
    return
  }
  const password = process.env.SHOWCASE_PASSWORD
  assertShowcasePassword(password)
  const { disconnectPrisma } = await import("../../src/lib/db.js")

  try {
    const { applyIntegratedShowcase } =
      await import("./showcase-integrated-apply.js")
    console.log(
      JSON.stringify(
        await applyIntegratedShowcase(password, target.database, december2026),
        null,
        2,
      ),
    )
  } finally {
    await disconnectPrisma()
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Integrated showcase seed failed",
  )
  process.exitCode = 1
})
