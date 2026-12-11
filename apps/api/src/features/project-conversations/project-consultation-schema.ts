import type { Prisma } from "../../generated/prisma/client.js"

// This release can be rolled out before enabling the additive consultation schema.
export const projectConsultationMigration =
  "20261211100000_project_chat_consultations"

export async function hasProjectConsultations(db: Prisma.TransactionClient) {
  if (process.env.NODE_ENV === "production") {
    const [result] = await db.$queryRaw<{ available: boolean }[]>`
      SELECT to_regclass('public."ProjectConsultation"') IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public._prisma_migrations
          WHERE migration_name = ${projectConsultationMigration}
            AND finished_at IS NOT NULL AND rolled_back_at IS NULL
        ) AS available
    `
    return result.available
  }
  const [result] = await db.$queryRaw<{ available: boolean }[]>`
    SELECT to_regclass('public."ProjectConsultation"') IS NOT NULL AS available
  `
  return result.available
}
