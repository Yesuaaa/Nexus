import type { Metadata } from "next"
import { PasswordRecoveryPage } from "@/features/auth/pages/password-recovery-page"

export const metadata: Metadata = {
  title: "Reset your password | EXP Digital Solutions",
}

export default async function ForgotPasswordPage({
  searchParams,
}: PageProps<"/forgot-password">) {
  const { portal } = await searchParams
  return (
    <PasswordRecoveryPage
      portal={portal === "workforce" ? "workforce" : "client"}
    />
  )
}
