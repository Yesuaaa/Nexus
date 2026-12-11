import "./public-inquiry-page.css"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { readPublicService } from "@/features/public-services/api/public-service-detail.server"
import { parseInquiryService } from "@/features/public-services/model/service-inquiry-link"
import { publicServicePath } from "@/features/public-services/model/public-service-link"
import { PublicInquiryPage } from "@/features/public-services/pages/public-inquiry-page"

export const metadata: Metadata = { title: "Send an inquiry" }

export default async function Page({
  params,
}: PageProps<"/explore/services/[id]/inquire">) {
  const { id } = await params
  if (!parseInquiryService(id)) notFound()
  const result = await readPublicService(
    id,
    (await headers()).get("x-forwarded-for"),
  )
  if (result.status === "missing") notFound()
  if (result.status === "unavailable")
    redirect("/explore/services/" + encodeURIComponent(id))
  const { service } = result
  if (id !== service.slug) redirect(publicServicePath(service) + "/inquire")
  return <PublicInquiryPage key={service.id} service={service} />
}
