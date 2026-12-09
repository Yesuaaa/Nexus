import type { Prisma } from "../../generated/prisma/client.js"

export const billingProjectLabelSelect = {
  id: true,
  name: true,
  client: { select: { fullName: true } },
  request: { select: { referenceNumber: true } },
} satisfies Prisma.ProjectSelect

export function billingProjectLabel(
  project: Prisma.ProjectGetPayload<{
    select: typeof billingProjectLabelSelect
  }>,
) {
  const client = project.client.fullName || "Client"
  const reference = project.request?.referenceNumber || project.id
  return `${project.name} · ${client} · ${reference}`
}
