import type { Metadata } from "next"
import { termsOfUse } from "@/features/legal/content/legal-content"
import { LegalPage } from "@/features/legal/pages/legal-page"

export const metadata: Metadata = {
  title: "Terms of Use | Converyn",
  description: termsOfUse.summary,
}

export default function TermsOfUsePage() {
  return <LegalPage document={termsOfUse} />
}
