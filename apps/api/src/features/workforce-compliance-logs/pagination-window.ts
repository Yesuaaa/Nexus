import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"

type LogWindow = {
  scope: string
  asOf: Date
  from: Date
  to: Date
  sourceSnapshot: string
  matchingIds?: string[]
}

export const maxSearchGroups = 10_000

export async function readLogWindow(
  tx: Prisma.TransactionClient,
  token: string,
  scope: string,
  asOf: Date | undefined,
) {
  const [window] = await tx.$queryRaw<LogWindow[]>`
    SELECT "scope", "asOf", "from", "to", "sourceSnapshot", "matchingIds"
    FROM public."WorkforceLogWindow"
    WHERE "id" = ${token}::uuid
      AND "scope" = ${scope}
      AND "asOf" = ${asOf ?? null}
      AND "expiresAt" > clock_timestamp()
  `
  if (!window)
    fail(
      409,
      "This log window is no longer available. Refresh logs to start again.",
    )
  return window
}

export async function saveLogWindow(
  tx: Prisma.TransactionClient,
  window: LogWindow,
) {
  const { id } = await tx.workforceLogWindow.create({
    data: window,
    select: { id: true },
  })
  return id
}

export async function purgeExpiredWorkforceLogWindows() {
  await getPrisma()!.$executeRaw`
    DELETE FROM public."WorkforceLogWindow" WHERE "expiresAt" <= clock_timestamp()
  `
}
