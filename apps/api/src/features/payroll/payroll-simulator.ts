export function isPayrollSimulatorEnabled() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.PAYROLL_LOCAL_SIMULATOR === "true"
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
