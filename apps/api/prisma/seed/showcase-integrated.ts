import "dotenv/config"
import { assertPhase2Target } from "./showcase-phase2-foundation.js"
import { assertShowcasePassword } from "./showcase-plan.js"

async function main() {
  const mode = process.argv[2] ?? "--dry-run"
  if (!["--dry-run", "--apply"].includes(mode) || process.argv.length > 3)
    throw new Error("Choose --dry-run or --apply")
  const target = assertPhase2Target(process.env)
  if (target.database !== "nexus_showcase")
    throw new Error(
      "The integrated fixture requires the separate local nexus_showcase database",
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
        await applyIntegratedShowcase(password, target.database),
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
