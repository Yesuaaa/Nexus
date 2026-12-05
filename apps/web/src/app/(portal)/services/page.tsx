import { ServicesPage } from "@/features/services/pages/services-page"
import { parseInquiryService } from "@/features/public-services/model/service-inquiry-link"

export default async function Page({ searchParams }: PageProps<"/services">) {
  return (
    <>
      <ServicesPage
        inquiryService={parseInquiryService((await searchParams).service)}
      />
    </>
  )
}
