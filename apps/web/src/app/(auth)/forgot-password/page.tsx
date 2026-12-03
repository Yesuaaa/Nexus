import { PasswordRecoveryPage } from "@/features/auth/pages/password-recovery-page"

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
