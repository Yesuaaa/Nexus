export function localShowcasePaymentEnabled(
  env: NodeJS.ProcessEnv,
  databaseName: string,
) {
  if (env.WORKFLOW_LOCAL_PAYMENT_SIMULATOR !== "true") return false
  if (env.NODE_ENV === "development" || env.NODE_ENV === "test") return true
  if (
    env.NODE_ENV !== "production" ||
    env.WORKFLOW_SHOWCASE_PAYMENT_SIMULATOR !== "true"
  )
    return false
  try {
    const databaseUrl = new URL(env.DATABASE_URL || env.DIRECT_URL || "")
    return (
      ["postgres:", "postgresql:"].includes(databaseUrl.protocol) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(databaseUrl.hostname) &&
      [...databaseUrl.searchParams.keys()].every((key) =>
        ["sslmode", "schema"].includes(key),
      ) &&
      databaseUrl.pathname === "/nexus_dev" &&
      databaseName === "nexus_dev"
    )
  } catch {
    return false
  }
}
