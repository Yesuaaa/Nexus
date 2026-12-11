import { getPrisma } from "../../lib/db.js"

export async function reconcileProjectStaffChats(): Promise<void> {
  const prisma = getPrisma()
  if (prisma)
    await prisma.$executeRaw`SELECT public.reconcile_booking_project_chats()`
}
