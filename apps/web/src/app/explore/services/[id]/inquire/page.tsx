import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { readPublicService } from "@/features/public-services/api/public-service-detail.server"
import {
  parseInquiryService,
  withInquiryService,
} from "@/features/public-services/model/service-inquiry-link"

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
  redirect(withInquiryService("/register", result.service.id))
}
