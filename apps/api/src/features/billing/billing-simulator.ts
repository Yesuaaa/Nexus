export function billingSimulatorEnabled(
  flag:
    | "BILLING_LOCAL_SIMULATOR"
    | "BILLING_LOCAL_DELIVERY"
    | "BILLING_LOCAL_RECURRING",
) {
  if (
    !["development", "test"].includes(process.env.NODE_ENV ?? "") ||
    process.env[flag] !== "true"
  )
    return false
  const url = URL.parse(
    process.env.DATABASE_URL || process.env.DIRECT_URL || "",
  )
  return (
    !!url &&
    ["postgres:", "postgresql:"].includes(url.protocol) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    [...url.searchParams.keys()].every((key) =>
      ["sslmode", "schema"].includes(key),
    )
  )
}
