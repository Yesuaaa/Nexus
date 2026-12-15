import type { Metadata } from "next"
import { PasswordRecoveryPage } from "@/features/auth/pages/password-recovery-page"

export const metadata: Metadata = {
  title: "Choose a new password | EXP Digital Solutions",
}

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/reset-password">) {
  const { portal } = await searchParams
  return (
    <PasswordRecoveryPage
      portal={portal === "workforce" ? "workforce" : "client"}
      reset
    />
  )
}
