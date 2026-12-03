"use client"

import Link from "next/link"
import { useRef, useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { CONTACT_PHONE_PATTERN, isValidEmail } from "@/lib/validation"
import { sendPublicInquiry } from "../api/public-services-api"
import { publicServicePath } from "../model/public-service-link"
import { withInquiryService } from "../model/service-inquiry-link"
import type { InquiryInput, PublicService } from "../model/types"

type Field =
  "fullName" | "email" | "contactNumber" | "subject" | "message" | "agreed"
type Errors = Partial<Record<Field, string>>
type Receipt = Awaited<ReturnType<typeof sendPublicInquiry>>["inquiry"]

function validate(input: Omit<InquiryInput, "submissionKey">): Errors {
  const errors: Errors = {}
  if (input.fullName.length < 2 || input.fullName.length > 100)
    errors.fullName = "Enter your full name (2–100 characters)."
  if (!isValidEmail(input.email)) errors.email = "Enter a valid email address."
  if (!CONTACT_PHONE_PATTERN.test(input.contactNumber))
    errors.contactNumber = "Enter a valid contact number."
  if (input.subject.length < 3 || input.subject.length > 160)
    errors.subject = "Enter a subject (3–160 characters)."
  if (input.message.length < 10 || input.message.length > 6000)
    errors.message = "Enter a message (10–6,000 characters)."
  if (!input.agreed)
    errors.agreed =
      "Acknowledge that submitting an inquiry does not confirm a booking."
  return errors
}

export function PublicInquiryPage({
  service,
}: {
  service: Pick<PublicService, "id" | "slug" | "name">
}) {
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState("")
  const [sending, setSending] = useState(false)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const inFlight = useRef(false)
  const draft = useRef<{ signature: string; key: string } | null>(null)

  function fieldProps(field: Field) {
    return {
      id: "inquiry-" + field,
      name: field,
      required: true,
      "aria-invalid": errors[field] ? true : undefined,
      "aria-describedby": errors[field] ? "inquiry-error-" + field : undefined,
    }
  }

  function fieldError(field: Field) {
    return (
      errors[field] && (
        <Alert
          variant="text"
          id={"inquiry-error-" + field}
          className="public-services-field-error"
        >
          {errors[field]}
        </Alert>
      )
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || receipt) return
    const fields = new FormData(event.currentTarget)
    const value = (name: string) => String(fields.get(name) ?? "").trim()
    const input = {
      fullName: value("fullName"),
      email: value("email").toLowerCase(),
      contactNumber: value("contactNumber"),
      subject: value("subject"),
      message: value("message"),
      agreed: fields.get("agreed") === "on",
      website: String(fields.get("website") ?? ""),
    }
    const issues = validate(input)
    setErrors(issues)
    setError("")
    const [first] = Object.keys(issues)
    if (first) {
      requestAnimationFrame(() =>
        document.getElementById("inquiry-" + first)?.focus(),
      )
      return
    }

    inFlight.current = true
    setSending(true)
    try {
      const signature = JSON.stringify(input)
      if (draft.current?.signature !== signature)
        draft.current = { signature, key: crypto.randomUUID() }
      const result = await sendPublicInquiry(service.id, {
        ...input,
        submissionKey: draft.current.key,
      })
      setReceipt(result.inquiry)
    } catch (reason) {
      setError(
        reason instanceof Error && reason.name !== "TimeoutError"
          ? reason.message
          : "The request timed out. You can retry with the same details.",
      )
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  return (
    <>
      <style>{inquiryPageStyles}</style>
      <Link href={publicServicePath(service)} className="public-services-back">
        Back to {service.name}
      </Link>
      <div className="public-services-inquiry-layout">
        <div className="public-services-inquiry-intro">
          <h1
            key={receipt ? "receipt" : "form"}
            tabIndex={receipt ? -1 : undefined}
            ref={
              receipt
                ? (heading) => {
                    heading?.focus()
                  }
                : undefined
            }
          >
            {receipt ? "Inquiry received" : "Inquire about a service"}
          </h1>
          <p>
            {receipt
              ? "Our team can follow up using the contact details you provided."
              : "Share what you have in mind and how we can reach you."}
          </p>
        </div>
        {receipt ? (
          <section
            aria-label="Submission details"
            className="public-services-inquiry-receipt"
          >
            <dl>
              <div>
                <dt>Selected service</dt>
                <dd>{service.name}</dd>
              </div>
              <div>
                <dt>Reference</dt>
                <dd>{receipt.id}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  {receipt.status[0] + receipt.status.slice(1).toLowerCase()}
                </dd>
              </div>
            </dl>
          </section>
        ) : (
          <form
            className="public-services-inquiry-form"
            onSubmit={submit}
            noValidate
            aria-busy={sending}
          >
            <p className="public-services-inquiry-service">
              Selected service <strong>{service.name}</strong>
            </p>
            <fieldset disabled={sending}>
              <legend>Contact information</legend>
              <div>
                <label htmlFor="inquiry-fullName">Full name</label>
                <FormInput
                  {...fieldProps("fullName")}
                  autoComplete="name"
                  maxLength={100}
                />
                {fieldError("fullName")}
              </div>
              <div className="public-services-form-grid">
                <div>
                  <label htmlFor="inquiry-email">Email</label>
                  <FormInput
                    {...fieldProps("email")}
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                  />
                  {fieldError("email")}
                </div>
                <div>
                  <label htmlFor="inquiry-contactNumber">Contact number</label>
                  <FormInput
                    {...fieldProps("contactNumber")}
                    type="tel"
                    autoComplete="tel"
                    maxLength={24}
                  />
                  {fieldError("contactNumber")}
                </div>
              </div>
            </fieldset>
            <fieldset disabled={sending}>
              <legend>Inquiry details</legend>
              <label htmlFor="inquiry-subject">Subject</label>
              <FormInput {...fieldProps("subject")} maxLength={160} />
              {fieldError("subject")}
              <label htmlFor="inquiry-message">Message</label>
              <FormTextarea
                {...fieldProps("message")}
                rows={5}
                maxLength={6000}
              />
              {fieldError("message")}
              <div className="public-services-honeypot" aria-hidden="true">
                <label htmlFor="inquiry-website">Website</label>
                <FormInput
                  id="inquiry-website"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>
              <label
                className="public-services-consent"
                htmlFor="inquiry-agreed"
              >
                <input {...fieldProps("agreed")} type="checkbox" />I understand
                that submitting an inquiry does not confirm a booking.
              </label>
              {fieldError("agreed")}
              {error && (
                <Alert className="public-services-form-error">{error}</Alert>
              )}
              <Button
                type="submit"
                variant="ghost"
                className="public-services-primary"
              >
                {sending ? "Sending inquiry…" : "Send inquiry"}
              </Button>
            </fieldset>
            <p className="public-services-small">
              Already a client?{" "}
              <Link
                href={withInquiryService("/login", service.id)}
                className="underline"
              >
                Sign in to make a service request
              </Link>
            </p>
          </form>
        )}
      </div>
    </>
  )
}

const inquiryPageStyles = `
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
.public-services-form-grid > div > label:first-child {
  margin-top: 20px;
}
.public-services-inquiry-form .public-services-consent {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  margin-top: 24px;
  font-size: 12px;
  line-height: 1.8;
  font-weight: 400;
  color: var(--catalog-muted);
}
.public-services-consent input {
  flex-shrink: 0;
  margin-top: 4px;
  width: 16px;
  height: 16px;
  accent-color: var(--catalog-blue);
}
.public-services-inquiry-form button[type="submit"] {
  margin-top: 24px;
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
