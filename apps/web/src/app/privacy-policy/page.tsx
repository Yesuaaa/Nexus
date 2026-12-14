import type { Metadata } from "next"
import { privacyPolicy } from "@/features/legal/content/legal-content"
import { LegalPage } from "@/features/legal/pages/legal-page"

export const metadata: Metadata = {
  title: "Privacy Policy | EXP Digital Solutions",
  description: privacyPolicy.summary,
}

export default function PrivacyPolicyPage() {
  return <LegalPage document={privacyPolicy} />
}
