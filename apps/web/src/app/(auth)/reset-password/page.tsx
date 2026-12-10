import { PasswordRecoveryPage } from "@/features/auth/pages/password-recovery-page"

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
