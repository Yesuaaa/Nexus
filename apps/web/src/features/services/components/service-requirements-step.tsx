"use client"

import { FormInput, FormTextarea } from "@/components/ui/form-input"

import { Form } from "@/components/ui/form"

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle2, ClipboardList, Tag } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  bookingUnavailableMessage,
  getClientServiceSpecialists,
  type ClientService,
} from "../api/client-services-api"
import type { ServiceSpecialist } from "../api/services-api"
import {
  projectRequirementsLimits,
  validateProjectRequirements,
  type ProjectRequirementsDraft,
} from "../model/project-requirements"
import type { ServicePricingOption } from "../model/service-pricing"
import { ServiceSpecialistPreference } from "./service-specialist-preference"
import { ServicePackageCard } from "./service-package-card"

const noSpecialists: ServiceSpecialist[] = []

const fields: {
  name: keyof ProjectRequirementsDraft
  label: string
  hint: string
  placeholder: string
  required: boolean
  rows?: number
}[] = [
  {
    name: "goals",
    label: "Project goals",
    hint: "What would you like to achieve? Tell us what success looks like for your business.",
    placeholder:
      "e.g. Reduce onboarding delays and make the process easier to follow.",
    required: true,
    rows: 4,
  },
  {
    name: "requirements",
    label: "Project requirements",
    hint: "Describe the deliverables, features, scope, or support you need.",
    placeholder:
      "e.g. A clear project plan, updated reference materials, and a handoff guide.",
    required: true,
    rows: 5,
  },
  {
    name: "expectedTimeline",
    label: "Expected timeline",
    hint: "Include a target start date, deadline, or duration. If you are flexible, let us know.",
    placeholder:
      "e.g. Begin in six weeks and complete within two months, or flexible.",
    required: true,
  },
  {
    name: "additionalDetails",
    label: "Additional details",
    hint: "Share your audience, brand guidelines, reference links, or anything else we should know.",
    placeholder:
      "Add relevant background, preferences, constraints, or links here.",
    required: false,
    rows: 4,
  },
]

export function ServiceRequirementsStep({
  service,
  selectedPackage,
  value,
  saved,
  specialistId,
  submitting,
  submissionError,
  alreadySubmitted,
  onStartNewRequest,
  onSpecialistChange,
  onChange,
  onSave,
  onSubmit,
}: {
  service: ClientService
  selectedPackage: ServicePricingOption
  value: ProjectRequirementsDraft
  saved: boolean
  specialistId: string | null
  submitting: boolean
  submissionError: string
  /** An earlier version of this request already reached the department. */
  alreadySubmitted: boolean
  onStartNewRequest: () => void
  onSpecialistChange: (id: string | null) => void
  onChange: (draft: ProjectRequirementsDraft) => void
  onSave: () => void
  onSubmit: (specialist: ServiceSpecialist | null) => void
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [submitted, setSubmitted] = useState(false)
  const {
    data: specialists = noSpecialists,
    loading: loadingSpecialists,
    error: specialistError,
    retry: retrySpecialists,
  } = useAsyncResource(
    (signal) => getClientServiceSpecialists(service.id, signal),
    [service.id],
  )
  const preferredSpecialist =
    specialists.find((specialist) => specialist.id === specialistId) ?? null
  const specialistConfirmed =
    specialistId === null ||
    (!loadingSpecialists && !specialistError && preferredSpecialist !== null)
  const errors = submitted ? validateProjectRequirements(value) : {}

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setSubmitted(true)
    const validationErrors = validateProjectRequirements(value)
    const firstInvalidField = Object.keys(validationErrors)[0]
    if (firstInvalidField) {
      const field = event.currentTarget.elements.namedItem(firstInvalidField)
      if (field instanceof HTMLElement) field.focus()
      return
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    if (submitter instanceof HTMLButtonElement && submitter.value === "save") {
      onSave()
    } else if (specialistConfirmed && service.bookingAvailable) {
      onSubmit(preferredSpecialist)
    }
  }

  return (
    <section className="mt-5" aria-labelledby="project-requirements-heading">
      <Form
        noValidate
        onSubmit={handleSubmit}
        className="grid grid-cols-[minmax(0,3fr)_minmax(0,1fr)] items-start gap-5 max-[900px]:grid-cols-1"
      >
        <div className="min-w-0 rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-6 max-[560px]:p-5">
          <h2
            ref={headingRef}
            id="project-requirements-heading"
            tabIndex={-1}
            className="m-0 rounded text-lg font-bold tracking-[-0.025em] text-[color:var(--portal-foreground,#101d35)] outline-none"
          >
            Tell us about your project
          </h2>
          <p className="mt-2 mb-6 text-sm leading-6 text-[color:var(--portal-muted-foreground,#587095)]">
            Fields marked with an asterisk are required.
          </p>

          <div className="grid gap-6">
            {fields.map((field) => {
              const id = `project-${field.name}`
              const error = errors[field.name]
              const inputProps = {
                id,
                name: field.name,
                value: value[field.name],
                required: field.required,
                disabled: submitting,
                maxLength: projectRequirementsLimits[field.name],
                placeholder: field.placeholder,
                "aria-invalid": error ? true : undefined,
                "aria-describedby": `${id}-hint${error ? ` ${id}-error` : ""}`,
                onChange: (
                  event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
                ) => onChange({ ...value, [field.name]: event.target.value }),
              }
              return (
                <div key={field.name} className="min-w-0">
                  <label
                    htmlFor={id}
                    className="text-sm font-semibold text-[color:var(--portal-selected-text,#243c69)]"
                  >
                    {field.label}{" "}
                    {field.required ? (
                      <span
                        aria-hidden="true"
                        className="text-[color:var(--portal-danger,#b4234d)]"
                      >
                        *
                      </span>
                    ) : (
                      <span className="text-xs font-normal text-[color:var(--portal-muted-foreground,#738096)]">
                        (optional)
                      </span>
                    )}
                  </label>
                  <p
                    id={`${id}-hint`}
                    className="mt-1 mb-2 text-sm leading-6 text-[color:var(--portal-muted-foreground,#687e9e)]"
                  >
                    {field.hint}
                  </p>
                  {field.rows ? (
                    <FormTextarea {...inputProps} rows={field.rows} />
                  ) : (
                    <FormInput
                      {...inputProps}
                      type="text"
                      // Only the Submit button may send the booking.
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.preventDefault()
                      }}
                    />
                  )}
                  <div className="mt-1.5 flex items-start justify-between gap-3">
                    {error && (
                      <Alert
                        variant="text"
                        id={`${id}-error`}
                        className="leading-5"
                      >
                        {error}
                      </Alert>
                    )}
                    <span
                      className="ml-auto shrink-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#687e9e)]"
                      aria-hidden="true"
                    >
                      {value[field.name].length.toLocaleString("en")} /{" "}
                      {projectRequirementsLimits[field.name].toLocaleString(
                        "en",
                      )}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-6">
            <p className="mt-0 mb-2 text-sm font-semibold text-[color:var(--portal-selected-text,#243c69)]">
              Preferred specialist{" "}
              <span className="text-xs font-normal text-[color:var(--portal-muted-foreground,#738096)]">
                (optional)
              </span>
            </p>
            <p className="mt-0 mb-3 text-sm leading-6 text-[color:var(--portal-muted-foreground,#587095)]">
              The department confirms who will work on your request during
              review.
            </p>
            {!specialistConfirmed && !loadingSpecialists && (
              <Alert variant="text" className="mt-2 text-sm">
                Your preferred specialist could not be confirmed. Retry or
                choose another option, including department assignment.
              </Alert>
            )}
            <ServiceSpecialistPreference
              serviceId={service.id}
              specialists={specialists}
              loading={loadingSpecialists}
              loadError={specialistError}
              retry={retrySpecialists}
              value={specialistId}
              submitting={submitting}
              onChange={onSpecialistChange}
            />
          </div>
        </div>

        <aside className="grid min-w-0 gap-4" aria-label="Project context">
          <div className="rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-5">
            <h3 className="m-0 mb-4 text-lg font-bold text-[color:var(--portal-foreground,#101d35)]">
              Request summary
            </h3>
            <ServicePackageCard
              variant="comparison"
              featured
              title={selectedPackage.name}
              description={selectedPackage.description}
              className="rounded-xl"
            >
              <p className="mt-4 mb-0 text-3xl font-medium text-white">
                {selectedPackage.price.label === "Custom quotation" ? (
                  "Custom"
                ) : (
                  <>
                    {selectedPackage.price.label === "Starting at" &&
                      "Starting at "}
                    {selectedPackage.price.amount}
                  </>
                )}
                <span className="ml-1 text-xs font-medium">
                  {selectedPackage.price.label === "Custom quotation"
                    ? "/quote"
                    : selectedPackage.price.suffix}
                </span>
              </p>
              <p className="mt-3 mb-0 text-sm text-white/90">
                {selectedPackage.description || service.description}
              </p>
            </ServicePackageCard>
            <dl className="mt-3 mb-4 grid text-sm">
              {[
                ["Service", service.name],
                ...(service.departments.length
                  ? [
                      [
                        "Department",
                        service.departments
                          .map((department) => department.name)
                          .join(" · "),
                      ],
                    ]
                  : []),
                [
                  "Preferred specialist",
                  specialistId === null
                    ? "Department to assign"
                    : (preferredSpecialist?.fullName ??
                      (loadingSpecialists
                        ? "Checking preference…"
                        : "Unconfirmed")),
                ],
              ].map(([label, detail]) => (
                <div
                  key={label}
                  className="grid grid-cols-2 gap-3 border-b border-[color:var(--portal-border,#e3e9f2)] py-3"
                >
                  <dt className="text-[color:var(--portal-muted-foreground,#587095)]">
                    {label}
                  </dt>
                  <dd className="m-0 text-right font-semibold text-[color:var(--portal-foreground,#101d35)] [overflow-wrap:anywhere]">
                    {detail}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex gap-3 rounded-xl bg-[var(--portal-selected,#eff3fa)] p-4 text-sm text-[color:var(--portal-selected-text,#243c69)]">
              <Tag
                size={18}
                className="shrink-0 text-[color:var(--portal-selected-text,#294c96)]"
                aria-hidden="true"
              />
              <div>
                <p className="m-0 font-bold">{selectedPackage.price.label}</p>
                <p className="mt-1 mb-0">
                  {selectedPackage.price.label === "Custom quotation"
                    ? "Pricing will be confirmed after we review your project requirements."
                    : `${selectedPackage.price.amount} ${selectedPackage.price.suffix}`}
                </p>
              </div>
            </div>
            {submissionError && (
              <Alert as="div" className="mt-4 text-sm leading-6">
                {submissionError}
                {alreadySubmitted && (
                  <>
                    <p className="mt-2 mb-0">
                      The version we received is in{" "}
                      <Link
                        href="/service-requests"
                        className="font-semibold underline"
                      >
                        Booked Requests
                      </Link>
                      . If these details should replace it, cancel it there
                      first.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-3 w-full rounded-full"
                      onClick={() => {
                        onStartNewRequest()
                        headingRef.current?.focus()
                      }}
                    >
                      Start a new request
                    </Button>
                  </>
                )}
              </Alert>
            )}
            <div className="mt-5 grid gap-2">
              <Button
                type="submit"
                variant="brand"
                disabled={
                  !service.bookingAvailable ||
                  !specialistConfirmed ||
                  submitting
                }
                aria-describedby={
                  service.bookingAvailable ? undefined : "booking-unavailable"
                }
                aria-busy={submitting}
                aria-label={
                  submitting
                    ? "Submitting request…"
                    : "Submit service request for review"
                }
                className="w-full rounded-full"
              >
                {submitting ? "Submitting request…" : "Submit request"}{" "}
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
              {!service.bookingAvailable && (
                <p
                  id="booking-unavailable"
                  className="m-0 text-center text-sm text-[color:var(--portal-muted-foreground,#587095)]"
                >
                  {bookingUnavailableMessage}
                </p>
              )}
              <Button
                type="submit"
                variant="outline"
                value="save"
                disabled={submitting}
                className="w-full rounded-full"
              >
                Save requirements
              </Button>
              <p className="mt-1 mb-0 text-center text-xs text-[color:var(--portal-muted-foreground,#587095)]">
                Review your project details and package before submitting.
              </p>
            </div>
            {saved && (
              <p
                role="status"
                className="mt-4 mb-0 flex items-start gap-2 rounded-xl bg-[#edf7f1] p-3 text-sm leading-5 text-[#19703a] dark:bg-[#173b2b] dark:text-[#a7e8bd]"
              >
                <CheckCircle2
                  size={18}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                Saved in this browser tab.
              </p>
            )}
          </div>
          {service.clientRequirements.length > 0 && (
            <div className="rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,#f5f8fd)] p-5">
              <h3 className="m-0 flex items-center gap-2 text-sm font-bold text-[color:var(--portal-selected-text,#243c69)]">
                <ClipboardList size={18} aria-hidden="true" /> What we’ll need
              </h3>
              <p className="mt-2 mb-3 text-sm leading-6 text-[color:var(--portal-muted-foreground,#587095)]">
                Keep these service requirements in mind when describing your
                project.
              </p>
              <ul className="m-0 list-disc space-y-2 pl-4 text-sm leading-6 text-[color:var(--portal-secondary-text,#405b80)]">
                {service.clientRequirements.map((requirement, index) => (
                  <li key={`${requirement}-${index}`}>{requirement}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </Form>
    </section>
  )
}
