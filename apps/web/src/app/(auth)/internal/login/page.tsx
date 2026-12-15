import type { Metadata } from "next"
import { AuthPage } from "@/features/auth/pages/auth-page"

export const metadata: Metadata = {
  title: "Staff sign in | EXP Digital Solutions",
}

export default function InternalLoginPage() {
  return <AuthPage mode="login" portal="workforce" />
}
