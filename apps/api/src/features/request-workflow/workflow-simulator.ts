import type { WorkflowTx } from "./workflow.access.js"
import { xenditCheckoutConfig } from "./xendit-client.js"

export async function workflowCheckoutMode(tx: WorkflowTx, clientId: string) {
  const checkout = xenditCheckoutConfig(clientId)
  if (checkout) return checkout.isTest ? "xendit-test" : "xendit-live"
  if (process.env.WORKFLOW_LOCAL_PAYMENT_SIMULATOR !== "true") return null
  const database =
    process.env.NODE_ENV === "production" &&
    process.env.WORKFLOW_SHOWCASE_PAYMENT_SIMULATOR === "true"
      ? await tx.$queryRaw<
          { name: string }[]
        >`SELECT current_database() AS name`
      : []
  return localShowcasePaymentEnabled(process.env, database[0]?.name ?? "")
    ? "local-simulator"
    : null
}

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
