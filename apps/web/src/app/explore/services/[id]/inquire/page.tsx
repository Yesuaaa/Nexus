import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { readPublicService } from "@/features/public-services/api/public-service-detail.server"
import { parseInquiryService } from "@/features/public-services/model/service-inquiry-link"
import { publicServicePath } from "@/features/public-services/model/public-service-link"
import { PublicInquiryPage } from "@/features/public-services/pages/public-inquiry-page"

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
  return (
    <>
      <style>{inquiryPageStyles}</style>
      <PublicInquiryPage key={service.id} service={service} />
    </>
  )
}

const inquiryPageStyles = `
.public-services-inquiry-back {
  min-height: 44px;
  color: var(--landing-action);
  font-weight: 600;
}
.public-services-inquiry-back:hover {
  color: var(--landing-action);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.public-services-inquiry-layout {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 80px;
  margin-top: 30px;
}
.public-services-inquiry-intro h1 {
  font-size: clamp(36px, 4vw, 52px);
  margin-top: 0;
  letter-spacing: -1.8px;
}
.public-services-inquiry-check {
  display: block;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  color: var(--catalog-blue);
}
.public-services-inquiry-intro > p {
  max-width: 360px;
  font-size: 15px;
  line-height: 1.9;
  color: var(--catalog-muted);
}
.public-services-inquiry-form,
.public-services-inquiry-receipt {
  min-width: 0;
  max-width: 640px;
}
.public-services-inquiry-form fieldset + fieldset {
  margin-top: 32px;
}
.public-services-inquiry-form legend {
  font-weight: 600;
  margin-bottom: 12px;
}
.public-services-inquiry-service,
.public-services-inquiry-receipt dl {
  margin: 0 0 28px;
}
.public-services-inquiry-service {
  border-inline-start: 2px solid var(--landing-blue);
  padding-inline-start: 12px;
}
.public-services-inquiry-service strong,
.public-services-inquiry-receipt dd {
  display: block;
  color: var(--catalog-ink);
  overflow-wrap: anywhere;
}
.public-services-inquiry-service,
.public-services-inquiry-receipt dt {
  color: var(--catalog-muted);
  font-size: 13px;
  line-height: 1.9;
}
.public-services-inquiry-receipt dl > div {
  border-bottom: 1px solid var(--catalog-line);
  padding-block: 12px;
}
.public-services-inquiry-form fieldset {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.public-services-inquiry-form label {
  display: block;
  margin-block: 20px 9px;
  color: var(--catalog-ink);
  font-size: 12px;
  font-weight: 500;
}
.public-services-inquiry-form fieldset > div:first-of-type > label:first-child,
.public-services-inquiry-form legend + label {
  margin-top: 0;
}
.public-services-inquiry-form input:not([type="checkbox"]),
.public-services-inquiry-form textarea {
  width: 100%;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--catalog-line);
  border-radius: 4px;
  background: transparent;
  color: var(--catalog-ink);
  font-size: 14px;
  line-height: 1.5;
}
.public-services-inquiry-form input[readonly] {
  background: rgb(18 18 20 / 4%);
  color: var(--catalog-muted);
}
.public-services-inquiry-form input:where(:not([type="checkbox"])):focus-visible,
.public-services-inquiry-form textarea:focus-visible {
  outline: none;
  border-color: var(--catalog-muted);
}
.public-services-inquiry-form input[aria-invalid="true"],
.public-services-inquiry-form textarea[aria-invalid="true"] {
  border-color: #b42318;
}
.public-services-inquiry-form textarea {
  resize: vertical;
  min-height: 100px;
}
.public-services-form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}
.public-services-name-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(0, 0.75fr);
}
.public-services-form-grid > div > label:first-child {
  margin-top: 20px;
}
.public-services-inquiry-form .public-services-consent {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  margin-top: 20px;
  font-size: 12px;
  line-height: 1.8;
  font-weight: 400;
  color: var(--catalog-muted);
}
.public-services-inquiry-form .public-services-consent-booking {
  margin-top: 10px;
}
.public-services-consent input {
  flex-shrink: 0;
  margin-top: 4px;
  width: 16px;
  height: 16px;
  accent-color: var(--catalog-blue);
}
.public-services-inquiry-form button[type="submit"] {
  margin-top: 20px;
}
.public-services-client-sign-in {
  margin-top: 16px;
}
.public-services-client-sign-in a,
.public-services-consent a {
  color: var(--landing-action);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.public-services-client-sign-in a:hover,
.public-services-consent a:hover {
  color: var(--landing-ink);
}
.public-services-field-error {
  display: block;
  margin-top: 7px;
  font-size: 12px;
  line-height: 1.6;
  color: #a8261d;
}
.public-services-form-error {
  padding: 14px;
  margin-top: 20px;
  color: #92251e;
  font-size: 13px;
  line-height: 1.8;
  background: #fbe9e7;
  border: 1px solid #edc5c0;
  border-radius: 4px;
}
.public-services-honeypot {
  position: absolute;
  left: -10000px;
  width: 1px;
  height: 1px;
  overflow: hidden;
}

@media (max-width: 1000px) {
  .public-services-inquiry-layout {
    gap: 35px;
  }
  .public-services-form-grid {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
@media (max-width: 760px) {
  .public-services-inquiry-layout {
    grid-template-columns: 1fr;
    gap: 35px;
  }
  .public-services-inquiry-intro > p {
    max-width: none;
  }
}

/* Match the client service cards with a cobalt base and circular hover reveal. */
@media (max-width: 760px) {
  .public-services-inquiry-intro h1 {
    font-size: 43px;
  }
}
@media (max-width: 540px) {
  .public-services-inquiry-intro h1 {
    font-size: 38px;
  }
}
`
