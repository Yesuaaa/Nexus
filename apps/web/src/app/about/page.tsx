import type { Metadata } from "next"
import { LandingAbout } from "@/features/landing/components/landing-about"
import { LandingContact } from "@/features/landing/components/landing-contact"
import { PublicServicesShell } from "@/features/public-services/components/public-services-shell"

export const metadata: Metadata = {
  title: "About EXP | EXP Digital Solutions",
  description:
    "Get to know EXP, a digital marketing agency in the Philippines, and learn about our work, founder, and awards.",
}

export default function AboutPage() {
  return (
    <PublicServicesShell hideFrame>
      <LandingAbout />
      <LandingContact href="/explore/services" />
    </PublicServicesShell>
  )
}
