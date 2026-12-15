export function isPayrollSimulatorEnabled() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.PAYROLL_LOCAL_SIMULATOR === "true"
  )
}

export function allowsPayrollWithoutPremiumReview(runReference: string) {
  const override = process.env.PAYROLL_SIMULATOR_SKIP_PREMIUM_REVIEW
  if (process.env.NODE_ENV !== "development" || !override) return false

  const database = URL.parse(
    process.env.DATABASE_URL || process.env.DIRECT_URL || "",
  )
  if (
    !database ||
    !["postgres:", "postgresql:"].includes(database.protocol) ||
    !["localhost", "127.0.0.1", "[::1]", "db"].includes(database.hostname) ||
    database.pathname !== "/nexus_dev" ||
    [...database.searchParams.keys()].some((key) => key !== "sslmode")
  )
    return false

  return (
    override === runReference ||
    (override === "true" && isPayrollSimulatorEnabled())
  )
}

export function isDecemberDemoLoginFixture(
  runReference: string,
  employeeNumber: string,
) {
  return (
    isPayrollSimulatorEnabled() &&
    runReference === "PR-2026-00008" &&
    employeeNumber === "SHOWCASE-OPS-ADMIN"
  )
}
