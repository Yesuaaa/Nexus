"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { sileo } from "@/lib/toast"
import { ArrowLeft, CheckCircle2 } from "lucide-react"
import { ServicePagination } from "../components/service-pagination"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { Pill } from "@/components/ui/pill"
import { ProgressMeter } from "@/components/ui/stat-strip"
import { serviceRequestStatuses } from "../model/service-request-status"
import { ApiError } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { contentClass, focusRing } from "@/components/layout/styles"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import {
  type ServiceSpecialist,
  type ServiceRequestReceipt,
} from "../api/services-api"
import {
  getClientService,
  listClientServices,
  submitClientServiceRequest,
  type ClientService,
} from "../api/client-services-api"
import { Button } from "@/components/ui/button"
import { SearchField } from "@/components/ui/search-field"
import { serviceIconOptions } from "../components/service-icon"
import { ServiceCard } from "../components/service-card"
import {
  createProjectRequirementsDraft,
  validateProjectRequirements,
} from "../model/project-requirements"
import { getServicePricingOptions } from "../model/service-pricing"
import {
  readServiceDraft,
  writeServiceDraft,
  clearServiceDraft,
} from "../model/service-draft"
import { errorMessage } from "@/lib/error-message"

const pageSize = 8
const packageUnavailableNotice =
  "Your package is no longer available. Choose another package; your project details are still here."

const ServicePackagesStep = dynamic(() =>
  import("../components/service-packages-step").then(
    (module) => module.ServicePackagesStep,
  ),
)
const ServiceRequirementsStep = dynamic(() =>
  import("../components/service-requirements-step").then(
    (module) => module.ServiceRequirementsStep,
  ),
)
const ServiceRequestConfirmation = dynamic(() =>
  import("../components/service-request-confirmation").then(
    (module) => module.ServiceRequestConfirmation,
  ),
)

function ServiceCardSkeleton() {
  return (
    <div
      className="aspect-square w-full animate-pulse rounded-2xl bg-[var(--portal-elevated,#e9eef7)] motion-reduce:animate-none"
      aria-hidden="true"
    />
  )
}

export function ClientServicesPage({
  inquiryService,
}: {
  inquiryService?: string
}) {
  const account = usePortalAccount()
  const [services, setServices] = useState<ClientService[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("all")
  const [page, setPage] = useState(1)
  const [detailState, setDetailState] = useState<{
    id: string
    error: string
  } | null>(null)
  const [openingServiceId, setOpeningServiceId] = useState<string | null>(null)
  const detailRequest = useRef(0)
  const [packageService, setPackageService] = useState<ClientService | null>(
    null,
  )
  const [revision, setRevision] = useState(0)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1)
  const [preferredSpecialistId, setPreferredSpecialistId] = useState<
    string | null
  >(null)
  const [submitting, setSubmitting] = useState(false)
  const [submissionError, setSubmissionError] = useState("")
  const [alreadySubmitted, setAlreadySubmitted] = useState(false)
  const [submittedRequest, setSubmittedRequest] = useState<{
    receipt: ServiceRequestReceipt
    specialistName: string | null
  } | null>(null)
  useEffect(() => {
    if (submittedRequest)
      document.getElementById("request-submitted-heading")?.focus()
  }, [submittedRequest])
  const submissionKey = useRef<string | null>(null)
  const submittingRef = useRef(false)
  const submissionErrorToast = useRef<string | null>(null)
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(
    null,
  )
  const [requirementsDraft, setRequirementsDraft] = useState(
    createProjectRequirementsDraft,
  )
  const [requirementsSaved, setRequirementsSaved] = useState(false)
  const [draftReady, setDraftReady] = useState(false)
  const [draftNotice, setDraftNotice] = useState("")
  const [pendingService, setPendingService] = useState<ClientService | null>(
    null,
  )
  const hydrated = useRef(false)
  const catalogRequest = useRef<{
    accountId: string
    revision: number
    promise: Promise<ClientService[]>
  } | null>(null)
  const selectedPackage = packageService
    ? getServicePricingOptions(packageService).find(
        (option) => option.id === selectedPackageId,
      )
    : undefined

  useEffect(() => {
    let active = true
    if (
      !catalogRequest.current ||
      catalogRequest.current.accountId !== account.id ||
      catalogRequest.current.revision !== revision
    ) {
      catalogRequest.current = {
        accountId: account.id,
        revision,
        promise: listClientServices(),
      }
    }
    catalogRequest.current.promise
      .then((availableServices) => {
        if (!active) return
        setServices(availableServices)
        setError("")
        if (!hydrated.current) {
          hydrated.current = true
          const draft = readServiceDraft(sessionStorage, account.id)
          const requested = availableServices.find(
            (item) => item.id === inquiryService,
          )
          if (
            requested &&
            !availableServices.some((item) => item.id === draft?.serviceId)
          ) {
            setPackageService(requested)
            setCurrentStep(2)
          }
          if (draft) {
            const service = availableServices.find(
              (item) => item.id === draft.serviceId,
            )
            if (service) {
              const packageExists = getServicePricingOptions(service).some(
                (item) => item.id === draft.packageId,
              )
              setPackageService(service)
              setSelectedPackageId(packageExists ? draft.packageId : null)
              setRequirementsDraft(draft.requirements)
              submissionKey.current = draft.submissionKey
              const validRequirements =
                Object.keys(validateProjectRequirements(draft.requirements))
                  .length === 0
              setRequirementsSaved(validRequirements)
              setCurrentStep(packageExists ? draft.step : 2)
              if (packageExists) {
                sileo.success({
                  title: "Draft restored",
                  description: "Your draft was restored from this browser tab.",
                })
              } else {
                setDraftNotice(packageUnavailableNotice)
              }
              setPreferredSpecialistId(draft.specialistId)
            } else {
              clearServiceDraft(sessionStorage, account.id)
              if (!requested)
                setDraftNotice(
                  "Your saved service is no longer available. Choose another service to start a new request.",
                )
            }
          }
        }
        if (active) setDraftReady(true)
      })
      .catch((caught: unknown) => {
        if (!active) return
        setError(
          errorMessage(caught, "Couldn't load services. Please try again."),
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [revision, account.id, inquiryService])

  useEffect(() => {
    if (!draftReady || !packageService || submittedRequest) return
    const saved = writeServiceDraft(sessionStorage, account.id, {
      serviceId: packageService.id,
      packageId: selectedPackageId,
      step: currentStep,
      requirements: requirementsDraft,
      specialistId: preferredSpecialistId,
      submissionKey: submissionKey.current,
    })
    if (!saved) {
      // Defer feedback so a blocked storage API does not interrupt typing.
      queueMicrotask(() =>
        setDraftNotice(
          "Your browser could not save this draft. Keep this page open until you submit.",
        ),
      )
    }
  }, [
    draftReady,
    packageService,
    selectedPackageId,
    currentStep,
    requirementsDraft,
    preferredSpecialistId,
    account.id,
    submittedRequest,
  ])

  const filteredServices = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return services.filter((service) => {
      const matchesCategory = category === "all" || service.iconKey === category
      const matchesSearch =
        query.length === 0 ||
        service.name.toLocaleLowerCase().includes(query) ||
        service.description.toLocaleLowerCase().includes(query) ||
        service.departments.some((department) =>
          department.name.toLocaleLowerCase().includes(query),
        )
      return matchesCategory && matchesSearch
    })
  }, [category, search, services])

  const pageCount = Math.max(1, Math.ceil(filteredServices.length / pageSize))
  const requestedService = services.find(
    (service) => service.id === inquiryService,
  )
  const currentPage = Math.min(page, pageCount)
  const pageStart = (currentPage - 1) * pageSize
  const visibleServices = filteredServices.slice(
    pageStart,
    pageStart + pageSize,
  )
  const firstVisible = filteredServices.length === 0 ? 0 : pageStart + 1
  const lastVisible = Math.min(pageStart + pageSize, filteredServices.length)

  function updateSearch(value: string) {
    setSearch(value)
    setPage(1)
  }

  function updateCategory(value: string) {
    setCategory(value)
    setPage(1)
  }

  function applyService(service: ClientService) {
    if (packageService?.id !== service.id) {
      const options = getServicePricingOptions(service)
      setSelectedPackageId(
        (options.find((option) => option.isRecommended) ?? options[0])?.id ??
          null,
      )
      setRequirementsDraft(createProjectRequirementsDraft())
      setRequirementsSaved(false)
      setPreferredSpecialistId(null)
      setSubmissionError("")
      setAlreadySubmitted(false)
      submissionKey.current = null
    }
    setPackageService(service)
    setCurrentStep(2)
    setDraftNotice("")
  }

  function exploreService(service: ClientService) {
    if (
      packageService &&
      packageService.id !== service.id &&
      Object.values(requirementsDraft).some((value) => value.trim())
    ) {
      setPendingService(service)
      return
    }
    applyService(service)
  }

  async function selectService(service: ClientService) {
    const request = ++detailRequest.current
    setDetailState(null)
    setOpeningServiceId(service.id)
    try {
      const current = await getClientService(service.id)
      if (request !== detailRequest.current) return
      exploreService(current)
      setDetailState(null)
    } catch (reason) {
      if (request !== detailRequest.current) return
      setDetailState({
        id: service.id,
        error: errorMessage(reason, "Could not load this service."),
      })
    } finally {
      if (request === detailRequest.current) setOpeningServiceId(null)
    }
  }

  /** Shows the current packages and prices after the API refused the old ones. */
  async function refreshSelectedService(id: string) {
    const current = await getClientService(id).catch(() => null)
    if (!current) return
    setPackageService(current)
    if (
      getServicePricingOptions(current).some(
        (option) => option.id === selectedPackageId,
      )
    )
      return
    setSelectedPackageId(null)
    setSubmissionError("")
    setDraftNotice(packageUnavailableNotice)
    setCurrentStep(2)
  }

  async function handleSubmitRequest(specialist: ServiceSpecialist | null) {
    if (
      submittingRef.current ||
      submittedRequest ||
      !packageService?.bookingAvailable ||
      !selectedPackage
    )
      return
    submittingRef.current = true
    setSubmitting(true)
    setSubmissionError("")
    setAlreadySubmitted(false)
    if (submissionErrorToast.current) {
      sileo.dismiss(submissionErrorToast.current)
      submissionErrorToast.current = null
    }
    try {
      submissionKey.current ??= crypto.randomUUID()
      writeServiceDraft(sessionStorage, account.id, {
        serviceId: packageService.id,
        packageId: selectedPackageId,
        step: 3,
        requirements: requirementsDraft,
        specialistId: preferredSpecialistId,
        submissionKey: submissionKey.current,
      })
      const receipt = await submitClientServiceRequest({
        ...requirementsDraft,
        serviceId: packageService.id,
        packageId:
          selectedPackage.id === "standard-service" ? null : selectedPackage.id,
        preferredSpecialistId,
        submissionKey: submissionKey.current,
      })
      setSubmittedRequest({
        receipt,
        specialistName: specialist?.fullName ?? null,
      })
      clearServiceDraft(sessionStorage, account.id)
      setDraftNotice("")
      sileo.success({ title: "Service request submitted for review" })
    } catch (error) {
      // Without a clear answer the request may have been saved. The key is kept
      // even when the details are edited next, so the API can tell a first
      // arrival from a second one and never books both.
      const answered = error instanceof ApiError
      const uncertain = !answered || error.status >= 500
      const received = answered && error.code === "REQUEST_ALREADY_SUBMITTED"
      const message = answered
        ? errorMessage(
            error,
            "We couldn’t submit your request. Please try again.",
          )
        : "We couldn’t confirm that your request was sent. Check your connection, then submit it again. It won’t be booked twice."
      setAlreadySubmitted(received)
      setSubmissionError(message)
      submissionErrorToast.current = await sileo.error({
        title: uncertain ? "Request not confirmed" : "Request not submitted",
        description: message,
      })
      if (answered && error.status === 409 && !received)
        await refreshSelectedService(packageService.id)
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <main
      className={cn(
        contentClass,
        "p-[clamp(20px,2.1vw,32px)]",
        currentStep === 2 &&
          packageService &&
          !submittedRequest &&
          "flex flex-col",
      )}
      aria-label="Services catalog"
      data-request-submitted={submittedRequest ? "" : undefined}
    >
      <PageHeader
        eyebrow={
          submittedRequest ? (
            <span className="text-[color:var(--portal-selected-text,#203f8c)]">
              Services
            </span>
          ) : (
            "Services"
          )
        }
        headingId={submittedRequest ? "request-submitted-heading" : undefined}
        tone="client"
        mobileActions="stack"
        actions={
          submittedRequest ? (
            <Pill className="rounded-lg bg-[var(--portal-warning-surface,#fff4d6)] px-3 py-1 text-sm font-semibold text-[color:var(--portal-warning,#755400)]">
              {serviceRequestStatuses.SUBMITTED.label}
            </Pill>
          ) : currentStep === 2 && packageService ? (
            <PageHeaderButton type="button" onClick={() => setCurrentStep(1)}>
              <ArrowLeft size={17} aria-hidden="true" /> Back to services
            </PageHeaderButton>
          ) : currentStep === 3 && packageService ? (
            <PageHeaderButton
              type="button"
              disabled={submitting}
              onClick={() => setCurrentStep(2)}
            >
              <ArrowLeft size={17} aria-hidden="true" /> Back to packages
            </PageHeaderButton>
          ) : undefined
        }
        title={
          submittedRequest ? (
            <span className="flex items-center gap-3 text-[color:var(--portal-foreground,black)]">
              <CheckCircle2
                size={32}
                className="shrink-0 text-[color:var(--portal-success,#19703a)]"
                aria-hidden="true"
              />
              Request submitted
            </span>
          ) : currentStep === 3 ? (
            "Share Your Requirements"
          ) : currentStep === 2 ? (
            "Choose Your Package"
          ) : (
            "Build Your Brand with EXP"
          )
        }
        description={
          submittedRequest ? (
            <span className="text-[color:var(--portal-secondary-text,#52627a)]">
              Your request is with the department for review.
            </span>
          ) : currentStep === 3 ? (
            "Help us understand what you need so we can shape the right solution."
          ) : currentStep === 2 ? (
            "Find the right package for your goals, with clear pricing and everything you need to get started."
          ) : (
            "Discover powerful digital services crafted to amplify your presence, connect with your audience, and turn ideas into real business impact."
          )
        }
      >
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <ProgressMeter
              value={currentStep}
              max={3}
              label="Service request progress"
              colorClass={
                submittedRequest
                  ? "bg-[var(--portal-brand,#203f8c)]"
                  : "bg-[var(--portal-brand,#294c96)]"
              }
            />
          </div>
          <span
            className={cn(
              "flex-none text-xs font-bold tracking-[0.04em] uppercase",
              submittedRequest
                ? "text-[color:var(--portal-selected-text,#203f8c)]"
                : "text-[color:var(--portal-selected-text,#173d8d)]",
            )}
          >
            Step {currentStep} of 3
          </span>
        </div>
      </PageHeader>

      {detailState && (
        <div
          className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-[color:var(--portal-border,#dce3ee)] p-3 text-xs text-[color:var(--portal-secondary-text,#52627a)]"
          role="alert"
        >
          {detailState.error}
          <Button
            variant="outline"
            className="h-8 text-xs"
            onClick={() => {
              const service = services.find(
                (item) => item.id === detailState.id,
              )
              if (service) void selectService(service)
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {inquiryService &&
        !loading &&
        !error &&
        !submittedRequest &&
        (requestedService ? (
          packageService?.id !== requestedService.id && (
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              disabled={submitting}
              onClick={() =>
                packageService
                  ? setPendingService(requestedService)
                  : applyService(requestedService)
              }
            >
              Continue inquiry for {requestedService.name}
            </Button>
          )
        ) : (
          <p className="mt-4 text-sm text-muted-foreground" role="status">
            This service is no longer available. You can browse the available
            services.
          </p>
        ))}
      {draftNotice && !submittedRequest && (
        <p
          role="status"
          className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] px-4 py-3 text-sm leading-6 text-[color:var(--portal-secondary-text,#405b80)]"
        >
          <span>{draftNotice}</span>
          <button
            type="button"
            onClick={() => setDraftNotice("")}
            className={cn(
              "min-h-9 shrink-0 cursor-pointer rounded-md px-2 text-sm font-semibold text-[color:var(--portal-selected-text,#294c96)]",
              focusRing,
            )}
            aria-label="Dismiss draft message"
          >
            Dismiss
          </button>
        </p>
      )}

      {submittedRequest && packageService && selectedPackage ? (
        <ServiceRequestConfirmation
          receipt={submittedRequest.receipt}
          serviceName={packageService.name}
          packageName={selectedPackage.name}
          specialistName={submittedRequest.specialistName}
          onBackToServices={() => {
            setSubmittedRequest(null)
            setPackageService(null)
            setSelectedPackageId(null)
            setRequirementsDraft(createProjectRequirementsDraft())
            setRequirementsSaved(false)
            setPreferredSpecialistId(null)
            submissionKey.current = null
            setCurrentStep(1)
          }}
        />
      ) : currentStep === 3 && packageService && selectedPackage ? (
        <ServiceRequirementsStep
          key={packageService.id}
          service={packageService}
          selectedPackage={selectedPackage}
          value={requirementsDraft}
          saved={requirementsSaved}
          specialistId={preferredSpecialistId}
          submitting={submitting}
          submissionError={submissionError}
          alreadySubmitted={alreadySubmitted}
          onStartNewRequest={() => {
            submissionKey.current = null
            setAlreadySubmitted(false)
            setSubmissionError("")
            writeServiceDraft(sessionStorage, account.id, {
              serviceId: packageService.id,
              packageId: selectedPackageId,
              step: currentStep,
              requirements: requirementsDraft,
              specialistId: preferredSpecialistId,
              submissionKey: null,
            })
            setDraftNotice(
              "Your earlier request is already with the department. Submitting now sends a separate, new request.",
            )
          }}
          onSpecialistChange={(id) => {
            setPreferredSpecialistId(id)
            if (!alreadySubmitted) setSubmissionError("")
          }}
          onChange={(draft) => {
            setRequirementsDraft(draft)
            setRequirementsSaved(false)
            if (!alreadySubmitted) setSubmissionError("")
          }}
          onSave={() => {
            if (!packageService) return
            const saved = writeServiceDraft(sessionStorage, account.id, {
              serviceId: packageService.id,
              packageId: selectedPackageId,
              step: currentStep,
              requirements: requirementsDraft,
              specialistId: preferredSpecialistId,
              submissionKey: submissionKey.current,
            })
            setRequirementsSaved(saved)
            if (!saved)
              sileo.error({
                title: "Draft could not be saved",
                description:
                  "Keep this tab open until you submit your request.",
              })
          }}
          onSubmit={handleSubmitRequest}
        />
      ) : currentStep === 2 && packageService ? (
        <ServicePackagesStep
          key={packageService.id}
          service={packageService}
          selectedId={selectedPackageId}
          onSelect={setSelectedPackageId}
          onContinue={() => {
            if (selectedPackage && packageService.bookingAvailable)
              setCurrentStep(3)
          }}
        />
      ) : (
        <section className="mt-5" aria-label="Browse services">
          <div className="grid grid-cols-[minmax(0,1fr)_224px] gap-3 max-[700px]:grid-cols-1">
            <SearchField
              size="large"
              label="Search services"
              value={search}
              onChange={(event) => updateSearch(event.target.value)}
              placeholder="Search services..."
              containerClassName="focus-within:!bg-background"
            />
            <Select value={category} onValueChange={updateCategory}>
              <SelectTrigger
                className={cn(
                  "h-12 rounded-xl border-[color:var(--portal-border,#dce3ee)] bg-background px-4 text-sm font-semibold text-[color:var(--portal-foreground,#17233a)] shadow-[0_1px_2px_rgb(31_55_94_/_4%)]",
                  focusRing,
                )}
                aria-label="Filter services by category"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {serviceIconOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {error ? (
            <EmptyState
              role="alert"
              className="mt-4 min-h-[360px] rounded-2xl"
              action={
                <button
                  type="button"
                  className={cn(
                    "min-h-10 cursor-pointer rounded-lg border border-[color:var(--portal-ring,#294c96)] bg-background px-4 text-xs font-semibold text-[color:var(--portal-selected-text,#294c96)] hover:bg-[var(--portal-selected,#eef3ff)]",
                    focusRing,
                  )}
                  onClick={() => {
                    setLoading(true)
                    setRevision((current) => current + 1)
                  }}
                >
                  Try again
                </button>
              }
            >
              <p className="m-0 text-sm font-semibold text-[color:var(--portal-selected-text,#243c69)]">
                {error}
              </p>
            </EmptyState>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-4 gap-3 max-[1200px]:grid-cols-3 max-[960px]:grid-cols-2 max-[560px]:grid-cols-1">
                {loading
                  ? Array.from({ length: pageSize }, (_, index) => (
                      <ServiceCardSkeleton key={index} />
                    ))
                  : visibleServices.map((service) => (
                      <ServiceCard
                        key={service.id}
                        service={service}
                        busy={openingServiceId === service.id}
                        onSelect={() => void selectService(service)}
                      />
                    ))}
              </div>

              {!loading && filteredServices.length === 0 && (
                <EmptyState
                  title="No services found"
                  description="Try a different search or department."
                  className="mt-4 min-h-[280px] rounded-2xl"
                />
              )}

              {!loading && filteredServices.length > 0 && (
                <ServicePagination
                  from={firstVisible}
                  to={lastVisible}
                  total={filteredServices.length}
                  page={currentPage}
                  pageCount={pageCount}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
        </section>
      )}

      {pendingService && (
        <ConfirmationDialog
          title="Start with a different service?"
          description={`Changing to ${pendingService.name} will clear the package, project details, and specialist preference in your current draft.`}
          confirmLabel="Change service"
          pendingLabel="Change service"
          cancelLabel="Keep current draft"
          pending={false}
          destructive={false}
          onClose={() => setPendingService(null)}
          onConfirm={() => {
            applyService(pendingService)
            setPendingService(null)
          }}
        />
      )}
    </main>
  )
}
