import type { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"
import { activeStaff } from "../../shared/query/accounts.js"

export function staffProjectThreadScope(userId: string) {
  return {
    kind: "PROJECT_STAFF",
    project: {
      clientId: { not: userId },
      request: { acceptedDepartment: { employees: { some: { userId } } } },
      staff: {
        some: { employee: { status: "ACTIVE", user: activeStaff, userId } },
      },
    },
  } satisfies Prisma.InternalConversationWhereInput
}

export async function requireStaffProjectChat(
  tx: Prisma.TransactionClient,
  userId: string,
  projectId: string,
  conversationId: unknown,
) {
  if (typeof conversationId !== "string" || !conversationId)
    return fail(400, "Choose a project staff chat")
  const thread = await tx.internalConversation.findFirst({
    where: {
      ...staffProjectThreadScope(userId),
      id: conversationId,
      projectId,
    },
    select: { id: true },
  })
  if (!thread) return fail(404, "Project staff chat not found")
  return thread.id
}
