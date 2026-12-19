import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { LandingContact } from "@/features/landing/components/landing-contact"
import { publicContentWidth } from "@/features/landing/components/landing-layout"
import { readPublicService } from "@/features/public-services/api/public-service-detail.server"
import { publicServicePath } from "@/features/public-services/model/public-service-link"
import { parseInquiryService } from "@/features/public-services/model/service-inquiry-link"
import { PublicServiceDetails } from "@/features/public-services/pages/public-services-page"

export async function generateMetadata({
  params,
}: PageProps<"/explore/services/[id]">): Promise<Metadata> {
  const { id } = await params
  if (!parseInquiryService(id)) return {}
  const result = await readPublicService(
    id,
    (await headers()).get("x-forwarded-for"),
  )
  return result.status === "available"
    ? { title: result.service.name, description: result.service.description }
    : {}
}

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  if (!parseInquiryService(id)) notFound()
  const result = await readPublicService(
    id,
    (await headers()).get("x-forwarded-for"),
  )
  if (result.status === "missing") notFound()
  const service = result.status === "available" ? result.service : null
  if (service && id !== service.slug) redirect(publicServicePath(service))

  return (
    <>
      <div className={`${publicContentWidth} pb-[clamp(3rem,6vw,5rem)]`}>
        <PublicServiceDetails service={service} />
      </div>
      <LandingContact
        href={
          service
            ? publicServicePath(service) + "/inquire"
            : "/explore/services"
        }
      />
    </>
  )
}
