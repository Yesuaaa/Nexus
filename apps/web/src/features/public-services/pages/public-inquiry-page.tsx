"use client"

import { Checkbox } from "@/components/ui/checkbox"

import Link from "next/link"
import { ArrowLeft, Copy } from "lucide-react"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { CheckIcon } from "@/components/ui/check-icon"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { CONTACT_PHONE_PATTERN, isValidEmail } from "@/lib/validation"
import { termsOfUseVersion } from "@/features/legal/content/legal-content"
import {
  PublicServiceError,
  sendPublicInquiry,
} from "../api/public-services-api"
import { publicServicePath } from "../model/public-service-link"
import {
  publicServiceNoteClass,
  publicServicePrimaryClass,
} from "../components/public-service-styles"
import { withInquiryService } from "../model/service-inquiry-link"
import type { InquiryInput, PublicService } from "../model/types"

type Field =
  | "firstName"
  | "lastName"
  | "email"
  | "contactNumber"
  | "subject"
  | "message"
  | "termsAccepted"
  | "agreed"
type Errors = Partial<Record<Field, string>>
type Receipt = Awaited<ReturnType<typeof sendPublicInquiry>>["inquiry"]

function validate(
  input: Omit<InquiryInput, "submissionKey">,
  name: { firstName: string; lastName: string },
): Errors {
  const errors: Errors = {}
  if (!name.firstName) errors.firstName = "Enter your first name."
  if (!name.lastName) errors.lastName = "Enter your last name."
  if (input.fullName.length > 100 && name.firstName && name.lastName)
    errors.firstName =
      "Use 100 characters or fewer for your first name, last name, and suffix combined."
  if (!isValidEmail(input.email)) errors.email = "Enter a valid email address."
  if (!CONTACT_PHONE_PATTERN.test(input.contactNumber))
    errors.contactNumber = "Enter a valid contact number."
  if (input.subject.length < 3 || input.subject.length > 160)
    errors.subject = "Enter a subject (3–160 characters)."
  if (input.message.length < 10 || input.message.length > 6000)
    errors.message = "Enter a message (10–6,000 characters)."
  if (!input.termsAccepted)
    errors.termsAccepted = "Agree to the terms before sending your inquiry."
  if (!input.agreed)
    errors.agreed = "Acknowledge that an inquiry does not confirm a booking."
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
  const reference = receipt ? "INQ-" + receipt.id : ""
  const [copyFeedback, setCopyFeedback] = useState("")
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(copyTimer.current), [])

  async function copyReference(reference: string) {
    try {
      await navigator.clipboard.writeText(reference)
      setCopyFeedback("Copied")
    } catch {
      setCopyFeedback(
        "Couldn’t copy. Select the reference to copy it manually.",
      )
    }
    clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopyFeedback(""), 2500)
  }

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
    const name = { firstName: value("firstName"), lastName: value("lastName") }
    const input = {
      fullName: [name.firstName, name.lastName, value("suffix")]
        .filter(Boolean)
        .join(" "),
      email: value("email").toLowerCase(),
      contactNumber: value("contactNumber"),
      subject: value("subject"),
      message: value("message"),
      agreed: fields.get("agreed") === "on",
      termsAccepted: fields.get("termsAccepted") === "on",
      termsVersion: termsOfUseVersion,
      website: String(fields.get("website") ?? ""),
    }
    const issues = validate(input, name)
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
      // Without an answer the inquiry may still have arrived. The same details
      // keep their submission key, so sending them again is safe.
      setError(
        reason instanceof PublicServiceError
          ? reason.message
          : "We couldn't confirm that your inquiry was sent. Check your connection, then send it again. The same details won't be sent twice.",
      )
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  return (
    <>
      <Link
        href={publicServicePath(service)}
        className="inline-flex min-h-11 items-center gap-2.5 text-xs font-semibold text-(color:--landing-action) underline-offset-[3px] hover:underline"
      >
        <ArrowLeft size={16} aria-hidden="true" className="shrink-0" />
        Back to {service.name} service
      </Link>
      <div className="public-services-inquiry-layout">
        <div className="public-services-inquiry-intro">
          <h1
            key={receipt ? "receipt" : "form"}
            className={receipt ? "flex items-center gap-3" : undefined}
            tabIndex={receipt ? -1 : undefined}
            ref={
              receipt
                ? (heading) => {
                    heading?.focus()
                  }
                : undefined
            }
          >
            {receipt && <CheckIcon className="public-services-inquiry-check" />}
            {receipt ? (
              <span className="min-w-0 text-inherit!">Inquiry received</span>
            ) : (
              "Let's talk about your project."
            )}
          </h1>
          <p>
            {receipt
              ? "Thanks for reaching out. We’ll follow up using the contact details you provided."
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
                <dd>
                  <span className="inline-flex max-w-full items-center gap-2 align-middle">
                    <span className="min-w-0">{reference}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-(color:--landing-action)"
                      aria-label="Copy inquiry reference"
                      onClick={() => void copyReference(reference)}
                    >
                      <Copy size={14} aria-hidden="true" />
                    </Button>
                  </span>
                  <Alert variant="info" as="span" className="ms-2">
                    {copyFeedback}
                  </Alert>
                  <p className={publicServiceNoteClass}>
                    Keep this reference for future follow-ups with our team.
                  </p>
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  {receipt.status === "PENDING"
                    ? "Received"
                    : receipt.status[0] + receipt.status.slice(1).toLowerCase()}
                </dd>
              </div>
            </dl>
            <Button
              asChild
              variant="ghost"
              className={publicServicePrimaryClass}
            >
              <Link href="/explore/services">Browse services</Link>
            </Button>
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
              <div className="public-services-form-grid public-services-name-grid">
                <div>
                  <label htmlFor="inquiry-firstName">First name</label>
                  <FormInput
                    {...fieldProps("firstName")}
                    autoComplete="given-name"
                    placeholder="e.g. Alex"
                    maxLength={100}
                  />
                  {fieldError("firstName")}
                </div>
                <div>
                  <label htmlFor="inquiry-lastName">Last name</label>
                  <FormInput
                    {...fieldProps("lastName")}
                    autoComplete="family-name"
                    placeholder="e.g. Rivera"
                    maxLength={100}
                  />
                  {fieldError("lastName")}
                </div>
                <div>
                  <label htmlFor="inquiry-suffix">Suffix (optional)</label>
                  <FormInput
                    id="inquiry-suffix"
                    name="suffix"
                    autoComplete="honorific-suffix"
                    placeholder="e.g. Jr."
                    maxLength={100}
                  />
                </div>
              </div>
              <div className="public-services-form-grid">
                <div>
                  <label htmlFor="inquiry-email">Email</label>
                  <FormInput
                    {...fieldProps("email")}
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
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
                    placeholder="e.g. +63 912 345 6789"
                    maxLength={24}
                  />
                  {fieldError("contactNumber")}
                </div>
              </div>
            </fieldset>
            <fieldset disabled={sending}>
              <legend>Inquiry details</legend>
              <label htmlFor="inquiry-subject">Subject</label>
              <FormInput
                {...fieldProps("subject")}
                maxLength={160}
                placeholder="e.g. Website redesign"
              />
              {fieldError("subject")}
              <label htmlFor="inquiry-message">Message</label>
              <FormTextarea
                {...fieldProps("message")}
                placeholder="Tell us about your goals and any timing you have in mind."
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
                htmlFor="inquiry-termsAccepted"
              >
                <Checkbox
                  {...fieldProps("termsAccepted")}
                  onChange={(event) => {
                    if (event.target.checked)
                      setErrors((current) => ({
                        ...current,
                        termsAccepted: undefined,
                      }))
                  }}
                />
                <span>
                  I agree to the{" "}
                  <Link href="/terms-of-use" target="_blank" rel="noopener">
                    Terms of Use
                  </Link>
                  , acknowledge the{" "}
                  <Link href="/privacy-policy" target="_blank" rel="noopener">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              {fieldError("termsAccepted")}
              <label
                className="public-services-consent public-services-consent-booking"
                htmlFor="inquiry-agreed"
              >
                <Checkbox
                  {...fieldProps("agreed")}
                  onChange={(event) => {
                    if (event.target.checked)
                      setErrors((current) => ({
                        ...current,
                        agreed: undefined,
                      }))
                  }}
                />
                <span>
                  I understand that an inquiry does not confirm a booking.
                </span>
              </label>
              {fieldError("agreed")}
              {error && (
                <Alert className="public-services-form-error">{error}</Alert>
              )}
              <Button
                type="submit"
                variant="ghost"
                className={publicServicePrimaryClass}
              >
                {sending ? "Sending inquiry…" : "Send inquiry"}
              </Button>
            </fieldset>
            <p
              className={`${publicServiceNoteClass} public-services-client-sign-in`}
            >
              Already a client?{" "}
              <Link href={withInquiryService("/login", service.id)}>
                Sign in to make a service request
              </Link>
            </p>
          </form>
        )}
      </div>
      <Alert variant="info" className="sr-only">
        {sending ? "Sending inquiry…" : null}
      </Alert>
    </>
  )
}
