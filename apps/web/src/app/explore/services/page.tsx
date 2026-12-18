import { LandingContact } from "@/features/landing/components/landing-contact"
import { PublicServicesPage } from "@/features/public-services/pages/public-services-page"

export default function Page() {
  return (
    <>
      <PublicServicesPage />
      <LandingContact href="#services-catalog" />
    </>
  )
}
