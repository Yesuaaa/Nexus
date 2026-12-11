"use client"

import { Checkbox } from "@/components/ui/checkbox"

import { Form } from "@/components/ui/form"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

import Image from "next/image"
import { useRef, useState, type ReactNode } from "react"
import {
  motion,
  Reorder,
  useDragControls,
  useReducedMotion,
} from "motion/react"
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowUp,
  GripVertical,
  ImagePlus,
  Plus,
  Trash2,
} from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { EmptyState } from "@/components/ui/empty-state"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { formFieldClass } from "@/components/ui/form-control-styles"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  SidePanel,
  SidePanelAlert,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import type { Department } from "@/features/departments/api/departments-api"
import { cn } from "@/lib/utils"
import { ApiError } from "@/features/auth/api/auth-api"
import {
  createService,
  getService,
  updateService,
  type Service,
  type ServiceIconKey,
} from "../api/services-api"
import { ServiceIcon, serviceIconOptions } from "./service-icon"
import { needsAmount, PriceFields } from "./service-price-fields"
import { serviceActionsTriggerId } from "./service-row-actions"
import { errorMessage } from "@/lib/error-message"
import { imageAsWebp } from "@/lib/image-as-webp"
import { RequiredMark } from "@/components/ui/required-mark"
import {
  RowActionLabel,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu"
import {
  pricingModelLabels,
  formatServicePrice,
} from "../model/service-pricing"

import { isValidCurrency } from "../model/pricing-validation"
import {
  changedServiceFields,
  newPackage,
  rebaseServiceForm,
  requirementLines,
  serviceFields,
  serviceFormValues,
  type BenefitDraft,
  type PackageDraft,
  type ServiceFormValues,
} from "../model/service-form"

const fieldClass = formFieldClass
const labelClass = "text-xs font-semibold"
const inputClass = `w-full min-w-0 rounded-lg border border-[color:var(--portal-control-border,#d6dfec)] bg-background px-3 text-sm font-normal text-foreground placeholder:text-[color:var(--portal-muted-foreground,#9aa8bb)] ${focusRing}`
const secondaryButtonClass = `inline-flex h-[34px] flex-none cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[color:var(--portal-border,#e1e4ea)] bg-background px-3 text-xs font-semibold whitespace-nowrap text-foreground transition-colors hover:bg-[var(--portal-hover,#f1f5fc)] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${focusRing}`
const removeButtonClass = `inline-flex cursor-pointer items-center gap-1 rounded-sm border-0 bg-transparent p-0 text-xs font-semibold text-[color:var(--portal-danger,#b4234d)] ${focusRing}`
const cardClass =
  "grid gap-3 rounded-lg border border-[color:var(--portal-border,#e8ebef)] p-3.5"
const imageTypes = ["image/jpeg", "image/png", "image/webp"]
const maxImageBytes = 2 * 1024 * 1024
const formSteps = [
  { label: "Details", description: "Basic information and service image" },
  { label: "Benefits", description: "Client-facing value and outcomes" },
  { label: "Requirements", description: "Client needs and consultation" },
  { label: "Packages", description: "Configure package details and pricing" },
] as const

function newBenefit(): BenefitDraft {
  return {
    id: `new-${crypto.randomUUID()}`,
    title: "",
    description: "",
  }
}

/** Position of the first value already used above it, ignoring case, or -1. */
function repeatedIndex(values: string[]) {
  const keys = values.map((value) => value.trim().toLocaleLowerCase())
  return keys.findIndex((key, index) => keys.indexOf(key) < index)
}

function DraggablePackageCard({
  id,
  name,
  disabled,
  onMove,
  onDragEnd,
  children,
}: {
  id: string
  name: string
  disabled: boolean
  onMove: (direction: -1 | 1) => void
  onDragEnd: () => void
  children: (grip: ReactNode) => ReactNode
}) {
  const controls = useDragControls()
  const reducedMotion = useReducedMotion()
  const grip = (
    <button
      type="button"
      aria-label={`Reorder ${name}`}
      aria-describedby="package-reorder-help"
      disabled={disabled}
      className={cn(
        "inline-flex size-10 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-[color:var(--portal-muted-foreground,#65718a)] hover:bg-[var(--portal-selected,#eef3ff)] active:cursor-grabbing disabled:cursor-default disabled:opacity-40",
        focusRing,
      )}
      onPointerDown={(event) => controls.start(event)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
        event.preventDefault()
        onMove(event.key === "ArrowUp" ? -1 : 1)
      }}
    >
      <GripVertical size={17} aria-hidden="true" />
    </button>
  )
  return (
    <Reorder.Item
      as="article"
      value={id}
      layout="position"
      dragListener={false}
      dragControls={controls}
      dragMomentum={false}
      dragElastic={0}
      onDragEnd={onDragEnd}
      whileDrag={
        reducedMotion
          ? { zIndex: 10 }
          : { zIndex: 10, boxShadow: "0 8px 24px rgba(18, 36, 73, 0.16)" }
      }
      transition={
        reducedMotion
          ? { duration: 0 }
          : { type: "tween", duration: 0.25, ease: "easeOut" }
      }
      className="relative overflow-hidden rounded-lg border border-[color:var(--portal-border,#dce3ee)] bg-background"
    >
      {children(grip)}
    </Reorder.Item>
  )
}

/**
 * Title and hint at the top of a wizard step. Plain text rather than a
 * heading, so the panel keeps a single heading (its title).
 */
function StepIntro({
  id,
  title,
  description,
  action,
}: {
  id: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3">
      <div className="min-w-0">
        <p
          id={id}
          className="m-0 text-[13px] font-[650] tracking-[-0.01em] text-[color:var(--portal-selected-text,#243c69)]"
        >
          {title}
        </p>
        {description && (
          <p className="mt-0.5 mb-0 text-[11px] leading-relaxed text-[color:var(--portal-muted-foreground,#738096)]">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  )
}

export function ServiceFormDialog({
  service,
  departments,
  onClose,
  onSaved,
  onReloaded,
}: {
  service: Service | null
  departments: Department[]
  onClose: () => void
  onSaved: (service: Service) => void
  /** The form fetched a newer version because someone else changed it. */
  onReloaded: (service: Service) => void
}) {
  const panel = useSidePanel(onClose)
  const reducedMotion = useReducedMotion()
  const bodyRef = useRef<HTMLDivElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  /** The version being edited; replaced when a stale save is refused. */
  const [saved, setSaved] = useState(service)
  const [values, setValues] = useState(() => serviceFormValues(service))
  const {
    name,
    description,
    iconKey,
    departmentIds,
    imageAltText,
    clientRequirements,
    requiresConsultation,
    requiresAgreement,
    requiresPayment,
    requiresQuotationApproval,
    consultationNotes,
    keyBenefits,
    packages,
  } = values
  const [imagePreviewUrl, setImagePreviewUrl] = useState(
    service?.imageUrl ?? null,
  )
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const imageChanged = imageDataUrl !== null || removeImage
  const [collapsedPackages, setCollapsedPackages] = useState<string[]>(() =>
    packages.slice(1).map((item) => item.id),
  )
  const [reorderAnnouncement, setReorderAnnouncement] = useState("")
  const [currentStep, setCurrentStep] = useState(0)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [processingImage, setProcessingImage] = useState(false)
  const isEditing = Boolean(service)
  /** Bring the top of the body (where errors and step intros sit) into view. */
  function scrollBodyToTop() {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }

  function showError(message: string) {
    setError(message)
    scrollBodyToTop()
  }

  function updateValues(update: Partial<ServiceFormValues>) {
    setValues((current) => ({ ...current, ...update }))
  }

  function setKeyBenefits(update: (current: BenefitDraft[]) => BenefitDraft[]) {
    setValues((current) => ({
      ...current,
      keyBenefits: update(current.keyBenefits),
    }))
  }

  function setPackages(update: (current: PackageDraft[]) => PackageDraft[]) {
    setValues((current) => ({ ...current, packages: update(current.packages) }))
  }

  function changedFields() {
    return changedServiceFields(
      saved,
      serviceFields(values, Boolean(imagePreviewUrl)),
    )
  }

  function requestClose() {
    if (submitting) return
    if (imageChanged || Object.keys(changedFields()).length)
      setConfirmingCancel(true)
    else panel.close()
  }

  function goToStep(step: number) {
    setError("")
    setCurrentStep(step)
    scrollBodyToTop()
  }

  function updatePackage(id: string, update: Partial<PackageDraft>) {
    setPackages((current) =>
      current.map((item) => (item.id === id ? { ...item, ...update } : item)),
    )
  }

  function reorderPackage(id: string, destinationId: string) {
    setPackages((current) => {
      const index = current.findIndex((item) => item.id === id)
      const target = current.findIndex((item) => item.id === destinationId)
      if (index < 0 || target < 0 || index === target) return current
      const next = [...current]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return next.map((item, displayOrder) => ({ ...item, displayOrder }))
    })
  }

  function movePackage(id: string, direction: -1 | 1) {
    const index = packages.findIndex((item) => item.id === id)
    const destination = packages[index + direction]
    if (index < 0 || !destination) return
    reorderPackage(id, destination.id)
    setReorderAnnouncement(
      `${packages[index].name.trim() || `Package ${index + 1}`} moved to position ${index + direction + 1} of ${packages.length}.`,
    )
  }

  function updateBenefit(id: string, update: Partial<BenefitDraft>) {
    setKeyBenefits((current) =>
      current.map((item) => (item.id === id ? { ...item, ...update } : item)),
    )
  }

  function selectRecommended(id: string, checked: boolean) {
    setPackages((current) =>
      current.map((item) => ({
        ...item,
        isRecommended: item.id === id ? checked : false,
      })),
    )
  }

  async function handleImage(file: File | undefined) {
    if (!file) return
    if (
      !imageTypes.includes(file.type) ||
      file.size === 0 ||
      file.size > maxImageBytes
    ) {
      showError("Choose a JPEG, PNG, or WebP image up to 2 MB")
      if (imageInputRef.current) imageInputRef.current.value = ""
      return
    }
    setProcessingImage(true)
    try {
      const image = await imageAsWebp(file)
      if (!image.size || image.size > maxImageBytes) {
        showError("The converted WebP image must be no larger than 2 MB")
        return
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () =>
          typeof reader.result === "string"
            ? resolve(reader.result)
            : reject(new Error("Image could not be read"))
        reader.onerror = () => reject(new Error("Image could not be read"))
        reader.readAsDataURL(image)
      })
      setImageDataUrl(dataUrl)
      setImagePreviewUrl(dataUrl)
      setRemoveImage(false)
      setValues((current) => ({
        ...current,
        imageAltText:
          current.imageAltText || `${current.name || "Service"} image`,
      }))
      setError("")
    } catch {
      showError("The selected image could not be converted or read")
    } finally {
      setProcessingImage(false)
      if (imageInputRef.current) imageInputRef.current.value = ""
    }
  }

  function validateStep(step: number) {
    if (step === 0) {
      if (name.trim().length < 2)
        return "Service name must contain at least 2 characters"
      if (description.trim().length < 2)
        return "Please enter a brief service description"
      if (departmentIds.length === 0)
        return "Please select at least one responsible department"
      if (imagePreviewUrl && imageAltText.trim().length < 2)
        return "Add alternative text for the service image"
    }
    if (step === 1) {
      for (const [index, benefit] of keyBenefits.entries()) {
        if (benefit.title.trim().length < 2)
          return `Enter a title for key benefit ${index + 1}`
        if (benefit.description.trim().length < 2)
          return `Enter a description for key benefit ${index + 1}`
      }
      const repeated = repeatedIndex(keyBenefits.map(({ title }) => title))
      if (repeated >= 0)
        return `Key benefit ${repeated + 1} repeats another title. Use a different one.`
    }
    if (step === 2) {
      const requirements = requirementLines(clientRequirements)
      if (requirements.length > 20)
        return `Keep client requirements to 20 lines. There are ${requirements.length}.`
      const long = requirements.findIndex((line) => line.length > 200)
      if (long >= 0)
        return `Shorten client requirement ${long + 1} to 200 characters or fewer.`
    }
    // Packages left alone are not sent, so older ones never block other edits.
    if (step === 3 && (!saved || changedFields().packages)) {
      if (packages.length === 0) return "Add at least one package"
      if (packages.length > 3 && packages.some((item) => item.isNew))
        return "A service can have up to 3 packages"
      for (const [index, servicePackage] of packages.entries()) {
        if (servicePackage.name.trim().length < 2)
          return `Enter a name for package ${index + 1}`
        if (servicePackage.description.trim().length < 2)
          return `Enter a description for package ${index + 1}`
        const savedWithoutFeatures = saved?.packages.some(
          (item) =>
            item.id === servicePackage.id && !item.includedFeatures.length,
        )
        if (
          !savedWithoutFeatures &&
          !servicePackage.features.some((feature) => feature.trim())
        ) {
          return `Add at least one included feature to package ${index + 1}`
        }
        if (!isValidCurrency(servicePackage.currency))
          return `Enter a recognized currency code for package ${index + 1}`
        if (
          needsAmount(servicePackage.pricingModel) &&
          (!Number.isFinite(Number(servicePackage.amount)) ||
            Number(servicePackage.amount) <= 0)
        ) {
          return `Enter a valid price for package ${index + 1}`
        }
        if (
          servicePackage.pricingModel === "RECURRING" &&
          !servicePackage.billingInterval
        ) {
          return `Select a billing interval for package ${index + 1}`
        }
      }
      const repeated = repeatedIndex(packages.map((item) => item.name))
      if (repeated >= 0)
        return `Package ${repeated + 1} repeats another package name. Use a different one.`
    }
    return ""
  }

  /** Keeps what was typed on top of the version someone else just saved. */
  async function loadLatest(current: Service) {
    const latest = await getService(current.id)
    const { values: merged, conflicts } = rebaseServiceForm(
      values,
      current,
      latest,
    )
    const hasImage = imageChanged
      ? Boolean(imagePreviewUrl)
      : Boolean(latest.imageUrl)
    const remaining = changedServiceFields(
      latest,
      serviceFields(merged, hasImage),
    )
    // An earlier save went through and only its response was lost.
    if (!imageChanged && !Object.keys(remaining).length) {
      panel.close(() => onSaved(latest))
      return
    }
    setSaved(latest)
    setValues(merged)
    if (!imageChanged) setImagePreviewUrl(latest.imageUrl)
    onReloaded(latest)
    showError(
      `Someone else changed this service. Your changes are kept and the rest shows the latest version. Review it and save again.${
        conflicts.length
          ? ` You both changed: ${conflicts.join(", ")}. Saving keeps your version.`
          : ""
      }`,
    )
  }

  function goToNextStep() {
    const validationError = validateStep(currentStep)
    if (validationError) {
      showError(validationError)
      return
    }
    goToStep(Math.min(currentStep + 1, formSteps.length - 1))
  }

  function goToPreviousStep() {
    goToStep(Math.max(currentStep - 1, 0))
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting || processingImage) return
    if (currentStep < formSteps.length - 1) {
      goToNextStep()
      return
    }
    for (let step = 0; step < formSteps.length; step++) {
      const validationError = validateStep(step)
      if (validationError) {
        setCurrentStep(step)
        if (step === 3) {
          const index = Number(validationError.match(/package (\d+)/i)?.[1]) - 1
          const invalid = packages[index]
          if (invalid)
            setCollapsedPackages((current) =>
              current.filter((id) => id !== invalid.id),
            )
        }
        showError(validationError)
        return
      }
    }

    setSubmitting(true)
    setError("")
    try {
      let result: Service
      if (saved) {
        const changes = changedFields()
        result = await updateService(saved.id, {
          ...changes,
          ...(imageDataUrl
            ? { imageDataUrl, imageAltText: imageAltText.trim() }
            : {}),
          ...(removeImage ? { removeImage } : {}),
          // Package prices replace the shared template older services used.
          ...(changes.packages
            ? { pricingTemplateId: null, pricingTemplate: null }
            : {}),
          updatedAt: saved.updatedAt,
        })
      } else {
        result = await createService({
          ...serviceFields(values, Boolean(imagePreviewUrl)),
          isActive: true,
          imageDataUrl,
          removeImage,
          pricingTemplateId: null,
          pricingTemplate: null,
        })
      }
      panel.close(() => onSaved(result))
    } catch (caught) {
      let failure = caught
      if (
        saved &&
        caught instanceof ApiError &&
        caught.code === "SERVICE_CHANGED"
      ) {
        try {
          await loadLatest(saved)
          return
        } catch (reloadError) {
          failure = reloadError
        }
      }
      showError(
        errorMessage(failure, "Couldn't save the service. Please try again."),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SidePanel
      open={panel.open}
      onOpenChange={(open) => {
        if (!open) requestClose()
      }}
      dismissible={false}
      busy={submitting}
      fallbackFocus={() =>
        service
          ? document.getElementById(serviceActionsTriggerId(service.id))
          : document.getElementById("service-management-heading")
      }
    >
      <SidePanelHeader
        title={isEditing ? "Edit Service" : "Create Service"}
        description={`Step ${currentStep + 1} of ${formSteps.length} · ${formSteps[currentStep].description}`}
        closeLabel="Close dialog"
        closeDisabled={submitting}
      />

      <nav
        className="@container flex-none border-b border-[color:var(--portal-border,#eceef1)] px-6 pt-4 pb-3.5 max-[560px]:px-5"
        aria-label="Service form progress"
      >
        <ol className="m-0 grid list-none grid-cols-4 gap-1.5 p-0">
          {formSteps.map((step, index) => {
            const isComplete = !isEditing && index < currentStep
            const isCurrent = index === currentStep
            return (
              <li
                key={step.label}
                className="relative flex min-w-0 flex-col items-center text-center"
                aria-current={isCurrent ? "step" : undefined}
              >
                {index > 0 && (
                  <span
                    className={cn(
                      "absolute top-[13px] right-1/2 h-px w-full -translate-y-1/2",
                      index <= currentStep
                        ? "bg-[var(--portal-brand,#203f8c)]"
                        : "bg-[var(--portal-skeleton,#dce3ed)]",
                    )}
                    aria-hidden="true"
                  />
                )}
                <button
                  type="button"
                  className={cn(
                    "relative z-10 flex w-full min-w-0 flex-col items-center gap-1.5 rounded-lg border-0 bg-transparent px-0.5 py-0 disabled:cursor-default",
                    isEditing &&
                      "cursor-pointer hover:enabled:bg-[var(--portal-hover,#f1f5fc)] disabled:opacity-60",
                    focusRing,
                  )}
                  onClick={() => goToStep(index)}
                  disabled={!isEditing || submitting}
                  aria-current={isCurrent ? "step" : undefined}
                >
                  <span
                    className={cn(
                      "relative z-10 grid size-7 place-items-center rounded-full border text-[11px] font-bold transition-colors motion-reduce:transition-none",
                      isComplete &&
                        "border-[color:var(--portal-brand,#203f8c)] bg-[var(--portal-brand,#203f8c)] text-white",
                      isCurrent &&
                        "border-[color:var(--portal-brand,#203f8c)] bg-[var(--portal-control-surface,white)] text-[color:var(--portal-selected-text,#203f8c)] ring-2 ring-[color:var(--portal-ring,#dce6fb)]",
                      !isComplete &&
                        !isCurrent &&
                        "border-[color:var(--portal-border,#d4dce8)] bg-[var(--portal-control-surface,white)] text-[color:var(--portal-muted-foreground,#8290a5)]",
                    )}
                  >
                    {isComplete ? (
                      <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      "block w-full truncate text-[10px] font-semibold @min-[480px]:text-[11px]",
                      isCurrent || isComplete
                        ? "text-[color:var(--portal-selected-text,#203f8c)]"
                        : "text-[color:var(--portal-muted-foreground,#8290a5)]",
                    )}
                  >
                    {step.label}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <Form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit}>
        <SidePanelBody ref={bodyRef} className="@container">
          {error && <SidePanelAlert>{error}</SidePanelAlert>}
          <fieldset
            disabled={submitting}
            className="m-0 grid min-w-0 content-start gap-5 border-0 p-0 disabled:opacity-60"
          >
            {currentStep === 0 && (
              <div
                role="group"
                className="grid gap-4"
                aria-labelledby="service-step-details"
              >
                <StepIntro id="service-step-details" title="Service details" />
                <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-4 @max-[440px]:grid-cols-1">
                  <div className="grid content-start gap-2">
                    <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-lg border border-dashed border-[color:var(--portal-border,#c9d4e5)] bg-[var(--portal-canvas,#f5f7fb)] text-[color:var(--portal-muted-foreground,#738096)]">
                      {imagePreviewUrl ? (
                        <Image
                          src={imagePreviewUrl}
                          alt={imageAltText || "Service preview"}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      ) : (
                        <ImagePlus size={26} aria-hidden="true" />
                      )}
                    </div>
                    <input
                      ref={imageInputRef}
                      id="service-image"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={processingImage}
                      className="peer sr-only"
                      onChange={(event) => handleImage(event.target.files?.[0])}
                    />
                    <label
                      htmlFor="service-image"
                      className={cn(
                        secondaryButtonClass,
                        "peer-disabled:pointer-events-none peer-disabled:opacity-50",
                        "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--portal-ring,#294a9b)]",
                      )}
                    >
                      Choose Image
                    </label>
                    {imagePreviewUrl && (
                      <button
                        type="button"
                        disabled={processingImage}
                        className={cn(removeButtonClass, "justify-center")}
                        onClick={() => {
                          setImageDataUrl(null)
                          setImagePreviewUrl(null)
                          updateValues({ imageAltText: "" })
                          setRemoveImage(true)
                          if (imageInputRef.current)
                            imageInputRef.current.value = ""
                        }}
                      >
                        Remove image
                      </button>
                    )}
                    <p className="m-0 text-[10px] leading-relaxed text-[color:var(--portal-muted-foreground,#8290a5)]">
                      JPEG, PNG, or WebP up to 2 MB. JPEG and PNG are converted
                      to WebP.
                    </p>
                  </div>
                  <div className="grid content-start gap-4">
                    <div className={fieldClass}>
                      <label className={labelClass} htmlFor="service-name">
                        Service Name <RequiredMark />
                      </label>
                      <FormInput
                        id="service-name"
                        value={name}
                        onChange={(event) =>
                          updateValues({ name: event.target.value })
                        }
                        maxLength={100}
                        required
                        autoFocus
                      />
                    </div>
                    <div className={fieldClass}>
                      <label
                        className={labelClass}
                        htmlFor="service-description"
                      >
                        Description <RequiredMark />
                      </label>
                      <FormTextarea
                        id="service-description"
                        value={description}
                        onChange={(event) =>
                          updateValues({ description: event.target.value })
                        }
                        maxLength={500}
                        required
                      />
                    </div>
                    {imagePreviewUrl && (
                      <div className={fieldClass}>
                        <label
                          className={labelClass}
                          htmlFor="service-image-alt"
                        >
                          Image Alternative Text <RequiredMark />
                        </label>
                        <FormInput
                          id="service-image-alt"
                          value={imageAltText}
                          onChange={(event) =>
                            updateValues({ imageAltText: event.target.value })
                          }
                          maxLength={160}
                          required
                        />
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 @max-[440px]:grid-cols-1">
                  <div className={fieldClass}>
                    <label className={labelClass} htmlFor="service-icon">
                      Icon Category
                    </label>
                    <Select
                      value={iconKey}
                      onValueChange={(value) =>
                        updateValues({ iconKey: value as ServiceIconKey })
                      }
                    >
                      <SelectTrigger
                        id="service-icon"
                        className={cn(inputClass, "h-10 shadow-none")}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="border-[color:var(--portal-control-border,#d6dfec)]">
                        {serviceIconOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            <span className="flex items-center gap-2">
                              <ServiceIcon iconKey={option.value} size={16} />
                              {option.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className={fieldClass}>
                    <label className={labelClass} htmlFor="service-departments">
                      Responsible Departments <RequiredMark />
                    </label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          id="service-departments"
                          type="button"
                          className={cn(
                            inputClass,
                            "flex h-10 cursor-pointer items-center justify-between gap-2 text-left shadow-none",
                          )}
                          aria-label="Select responsible departments"
                        >
                          <span
                            className={cn(
                              "truncate",
                              departmentIds.length === 0 &&
                                "text-[color:var(--portal-muted-foreground,#9aa8bb)]",
                            )}
                          >
                            {departmentIds.length === 0
                              ? "Select departments"
                              : `${departmentIds.length} selected`}
                          </span>
                          <ChevronDown size={15} aria-hidden="true" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="start"
                        variant="compact"
                        className="border-[color:var(--portal-control-border,#d6dfec)]"
                      >
                        {departments.map((department) => (
                          <DropdownMenuCheckboxItem
                            key={department.id}
                            className="text-xs font-normal"
                            checked={departmentIds.includes(department.id)}
                            onCheckedChange={(checked) =>
                              updateValues({
                                departmentIds: checked
                                  ? [...departmentIds, department.id]
                                  : departmentIds.filter(
                                      (id) => id !== department.id,
                                    ),
                              })
                            }
                            onSelect={(event) => event.preventDefault()}
                          >
                            {department.name}
                          </DropdownMenuCheckboxItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {departments.length === 0 && (
                      <p className="m-0 text-[11px] text-[color:var(--portal-danger,#bc3649)]">
                        Create a department before creating a service.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {currentStep === 1 && (
              <div
                role="group"
                className="grid gap-4"
                aria-labelledby="service-step-benefits"
              >
                <StepIntro
                  id="service-step-benefits"
                  title="Key Benefits"
                  description="Add the outcomes clients can expect. These appear as expandable items in the service modal."
                  action={
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      onClick={() =>
                        setKeyBenefits((current) => [...current, newBenefit()])
                      }
                      disabled={keyBenefits.length >= 10}
                    >
                      <Plus size={14} aria-hidden="true" /> Add Benefit
                    </button>
                  }
                />
                {keyBenefits.length === 0 && (
                  <EmptyState
                    size="sm"
                    description="No key benefits configured yet."
                  />
                )}
                {keyBenefits.map((benefit, index) => (
                  <article key={benefit.id} className={cardClass}>
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="m-0 text-xs font-[650]">
                        Benefit {index + 1}
                      </h3>
                      <button
                        type="button"
                        className={removeButtonClass}
                        onClick={() =>
                          setKeyBenefits((current) =>
                            current.filter((item) => item.id !== benefit.id),
                          )
                        }
                      >
                        <Trash2 size={13} aria-hidden="true" /> Remove
                      </button>
                    </div>
                    <div className={fieldClass}>
                      <label
                        className={labelClass}
                        htmlFor={`${benefit.id}-title`}
                      >
                        Benefit Title
                      </label>
                      <FormInput
                        id={`${benefit.id}-title`}
                        value={benefit.title}
                        onChange={(event) =>
                          updateBenefit(benefit.id, {
                            title: event.target.value,
                          })
                        }
                        maxLength={120}
                        required
                      />
                    </div>
                    <div className={fieldClass}>
                      <label
                        className={labelClass}
                        htmlFor={`${benefit.id}-description`}
                      >
                        Benefit Description
                      </label>
                      <FormTextarea
                        id={`${benefit.id}-description`}
                        value={benefit.description}
                        onChange={(event) =>
                          updateBenefit(benefit.id, {
                            description: event.target.value,
                          })
                        }
                        maxLength={500}
                        required
                      />
                    </div>
                  </article>
                ))}
              </div>
            )}

            {currentStep === 2 && (
              <div
                role="group"
                className="grid gap-4"
                aria-labelledby="service-step-requirements"
              >
                <StepIntro
                  id="service-step-requirements"
                  title="Client Requirements & Consultation"
                  description="Define what clients should provide before a request proceeds."
                />
                <div className={fieldClass}>
                  <label className={labelClass} htmlFor="client-requirements">
                    Client Requirements{" "}
                    <span className="font-normal text-[color:var(--portal-muted-foreground,#8290a5)]">
                      (one per line)
                    </span>
                  </label>
                  <FormTextarea
                    id="client-requirements"
                    value={clientRequirements}
                    onChange={(event) =>
                      updateValues({ clientRequirements: event.target.value })
                    }
                    placeholder="Brand guidelines&#10;Project brief&#10;Target launch date"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <Checkbox
                    checked={requiresConsultation}
                    onChange={(event) =>
                      updateValues({
                        requiresConsultation: event.target.checked,
                      })
                    }
                  />
                  Consultation is required before proceeding
                </label>
                {requiresConsultation && (
                  <div className={fieldClass}>
                    <label className={labelClass} htmlFor="consultation-notes">
                      Consultation Notes
                    </label>
                    <FormTextarea
                      id="consultation-notes"
                      value={consultationNotes}
                      onChange={(event) =>
                        updateValues({ consultationNotes: event.target.value })
                      }
                      maxLength={500}
                      placeholder="Explain the consultation process or preparation needed."
                    />
                  </div>
                )}
                <fieldset className="m-0 grid min-w-0 gap-3 rounded-lg border border-[color:var(--portal-border,#e8ebef)] p-4">
                  <legend className="float-left w-full p-0">
                    <span className="block text-xs font-semibold text-foreground">
                      Commencement requirements
                    </span>
                    <span className="mt-1 block text-[11px] leading-5 font-normal text-[color:var(--portal-muted-foreground,#738096)]">
                      These rules apply to newly accepted requests. Existing
                      conversations retain their agreed requirements.
                    </span>
                  </legend>
                  <label className="flex items-center gap-2 text-xs">
                    <Checkbox
                      checked={requiresAgreement}
                      onChange={(event) =>
                        updateValues({
                          requiresAgreement: event.target.checked,
                        })
                      }
                    />
                    Approved signed agreement required
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <Checkbox
                      checked={requiresPayment}
                      onChange={(event) =>
                        updateValues({ requiresPayment: event.target.checked })
                      }
                    />
                    Verified commencement payment required
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <Checkbox
                      checked={requiresQuotationApproval}
                      onChange={(event) =>
                        updateValues({
                          requiresQuotationApproval: event.target.checked,
                        })
                      }
                    />
                    Assigned approver must authorize quotations before the
                    client receives them
                  </label>
                </fieldset>
              </div>
            )}

            {currentStep === 3 && (
              <div
                role="group"
                className="grid gap-4"
                aria-labelledby="service-step-packages"
              >
                <StepIntro
                  id="service-step-packages"
                  title="Service Packages"
                  description={
                    saved && !saved.packages.length
                      ? "This service has no packages yet. The suggestion below is added only if you edit it."
                      : "Add up to three packages. Active packages appear to clients in display order."
                  }
                  action={
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      onClick={() =>
                        setPackages((current) => [
                          ...current,
                          newPackage(
                            Math.min(
                              10000,
                              Math.max(
                                -1,
                                ...current.map((item) => item.displayOrder),
                              ) + 1,
                            ),
                          ),
                        ])
                      }
                      disabled={packages.length >= 3}
                    >
                      <Plus size={14} aria-hidden="true" /> Add Package
                    </button>
                  }
                />
                {packages.length === 0 && (
                  <EmptyState size="sm" description="No packages configured." />
                )}
                <p id="package-reorder-help" className="sr-only">
                  Drag to reorder, or use the up and down arrow keys.
                </p>
                <p role="status" aria-live="polite" className="sr-only">
                  {reorderAnnouncement}
                </p>
                <Reorder.Group
                  as="div"
                  axis="y"
                  values={packages.map((item) => item.id)}
                  onReorder={(order) => {
                    setPackages((current) => {
                      const byId = new Map(
                        current.map((item) => [item.id, item]),
                      )
                      if (
                        order.length !== current.length ||
                        order.some((id) => !byId.has(id))
                      )
                        return current
                      return order.map((id, displayOrder) => ({
                        ...byId.get(id)!,
                        displayOrder,
                      }))
                    })
                  }}
                  className="grid gap-4"
                >
                  {packages.map((servicePackage, index) => {
                    const collapsed = collapsedPackages.includes(
                      servicePackage.id,
                    )
                    const packageName =
                      servicePackage.name.trim() || `Package ${index + 1}`
                    const canFormatPrice =
                      isValidCurrency(servicePackage.currency) &&
                      Number.isFinite(Number(servicePackage.amount)) &&
                      Number(servicePackage.amount) > 0
                    const price = canFormatPrice
                      ? formatServicePrice({
                          pricingModel: servicePackage.pricingModel,
                          currency: servicePackage.currency,
                          amount: servicePackage.amount,
                          billingInterval: servicePackage.billingInterval,
                          isPublic: true,
                        })
                      : null
                    const priceSummary =
                      servicePackage.pricingModel === "CUSTOM_QUOTE"
                        ? "Custom quotation"
                        : price
                          ? `${price.label === "Starting at" ? "Starting at " : ""}${price.amount} ${price.suffix}`.trim()
                          : pricingModelLabels[servicePackage.pricingModel]
                    return (
                      <DraggablePackageCard
                        key={servicePackage.id}
                        id={servicePackage.id}
                        name={packageName}
                        disabled={packages.length < 2}
                        onMove={(direction) =>
                          movePackage(servicePackage.id, direction)
                        }
                        onDragEnd={() =>
                          setReorderAnnouncement("Package order updated.")
                        }
                      >
                        {(grip) => (
                          <>
                            <div className="flex items-center gap-1 px-3 py-2">
                              {grip}
                              <button
                                type="button"
                                aria-expanded={!collapsed}
                                aria-controls={`${servicePackage.id}-content`}
                                onClick={() =>
                                  setCollapsedPackages((current) =>
                                    collapsed
                                      ? current.filter(
                                          (id) => id !== servicePackage.id,
                                        )
                                      : [...current, servicePackage.id],
                                  )
                                }
                                className={cn(
                                  "flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left",
                                  focusRing,
                                )}
                              >
                                <ChevronDown
                                  size={16}
                                  aria-hidden="true"
                                  className={cn(
                                    "shrink-0 text-[color:var(--portal-secondary-text,#526686)] transition-transform",
                                    !collapsed && "rotate-180",
                                  )}
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-semibold text-foreground">
                                    {packageName}
                                  </span>
                                  <span className="mt-0.5 block truncate text-xs text-[color:var(--portal-muted-foreground,#65718a)]">
                                    {priceSummary}
                                  </span>
                                </span>
                              </button>
                              <RowActionsMenu
                                triggerLabel={`Actions for ${packageName}`}
                                items={[
                                  {
                                    action: "up",
                                    label: (
                                      <RowActionLabel icon={ArrowUp}>
                                        Move up
                                      </RowActionLabel>
                                    ),
                                    disabled: index === 0,
                                  },
                                  {
                                    action: "down",
                                    label: (
                                      <RowActionLabel icon={ArrowDown}>
                                        Move down
                                      </RowActionLabel>
                                    ),
                                    disabled: index === packages.length - 1,
                                  },
                                  {
                                    action: "remove",
                                    label: (
                                      <RowActionLabel icon={Trash2}>
                                        Remove package
                                      </RowActionLabel>
                                    ),
                                    separatorBefore: true,
                                  },
                                ]}
                                onAction={(action) => {
                                  if (action === "up")
                                    movePackage(servicePackage.id, -1)
                                  if (action === "down")
                                    movePackage(servicePackage.id, 1)
                                  if (action === "remove") {
                                    setPackages((current) =>
                                      current.filter(
                                        (item) => item.id !== servicePackage.id,
                                      ),
                                    )
                                    setCollapsedPackages((current) =>
                                      current.filter(
                                        (id) => id !== servicePackage.id,
                                      ),
                                    )
                                  }
                                }}
                              />
                            </div>
                            <motion.div
                              id={`${servicePackage.id}-content`}
                              aria-hidden={collapsed}
                              inert={collapsed}
                              initial={false}
                              animate={{
                                height: collapsed ? 0 : "auto",
                                opacity: collapsed ? 0 : 1,
                              }}
                              transition={
                                reducedMotion
                                  ? { duration: 0 }
                                  : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                              }
                              className="overflow-hidden"
                            >
                              <fieldset
                                disabled={collapsed}
                                className="m-0 grid min-w-0 gap-5 border-0 border-t border-[color:var(--portal-border,#e8ebef)] px-4 py-4"
                              >
                                <section
                                  className="grid gap-3"
                                  aria-label={`General information for ${packageName}`}
                                >
                                  <h4 className="m-0 text-xs font-semibold text-[color:var(--portal-selected-text,#243c69)]">
                                    General Information
                                  </h4>
                                  <div className={fieldClass}>
                                    <label
                                      className={labelClass}
                                      htmlFor={`${servicePackage.id}-name`}
                                    >
                                      Package Name
                                    </label>
                                    <FormInput
                                      id={`${servicePackage.id}-name`}
                                      value={servicePackage.name}
                                      onChange={(event) =>
                                        updatePackage(servicePackage.id, {
                                          name: event.target.value,
                                        })
                                      }
                                      maxLength={80}
                                      required
                                    />
                                  </div>
                                  <div className={fieldClass}>
                                    <label
                                      className={labelClass}
                                      htmlFor={`${servicePackage.id}-description`}
                                    >
                                      Description
                                    </label>
                                    <FormTextarea
                                      id={`${servicePackage.id}-description`}
                                      value={servicePackage.description}
                                      onChange={(event) =>
                                        updatePackage(servicePackage.id, {
                                          description: event.target.value,
                                        })
                                      }
                                      maxLength={500}
                                      required
                                    />
                                  </div>
                                  <div className={fieldClass}>
                                    <span className={labelClass}>
                                      Included Features
                                    </span>
                                    {servicePackage.features.map(
                                      (feature, featureIndex) => (
                                        <div
                                          key={featureIndex}
                                          className="flex items-center gap-2"
                                        >
                                          <FormInput
                                            aria-label={`Included feature ${featureIndex + 1} for ${packageName}`}
                                            value={feature}
                                            maxLength={160}
                                            onChange={(event) => {
                                              const features = [
                                                ...servicePackage.features,
                                              ]
                                              features[featureIndex] =
                                                event.target.value
                                              updatePackage(servicePackage.id, {
                                                features,
                                              })
                                            }}
                                          />
                                          <button
                                            type="button"
                                            aria-label={`Remove feature ${featureIndex + 1} from ${packageName}`}
                                            className={cn(
                                              "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[color:var(--portal-danger,#b4234d)] hover:bg-[var(--portal-danger-hover,#fff1f3)]",
                                              focusRing,
                                            )}
                                            onClick={() => {
                                              const features =
                                                servicePackage.features.filter(
                                                  (_, itemIndex) =>
                                                    itemIndex !== featureIndex,
                                                )
                                              updatePackage(servicePackage.id, {
                                                features: features.length
                                                  ? features
                                                  : [""],
                                              })
                                            }}
                                          >
                                            <Trash2
                                              size={15}
                                              aria-hidden="true"
                                            />
                                          </button>
                                        </div>
                                      ),
                                    )}
                                    <button
                                      type="button"
                                      className={cn(
                                        secondaryButtonClass,
                                        "justify-self-start",
                                      )}
                                      disabled={
                                        servicePackage.features.length >= 30
                                      }
                                      onClick={() =>
                                        updatePackage(servicePackage.id, {
                                          features: [
                                            ...servicePackage.features,
                                            "",
                                          ],
                                        })
                                      }
                                    >
                                      <Plus size={14} aria-hidden="true" /> Add
                                      feature
                                    </button>
                                  </div>
                                </section>
                                <section
                                  className="grid gap-3 border-t border-[color:var(--portal-border,#e8ebef)] pt-4"
                                  aria-label={`Pricing for ${packageName}`}
                                >
                                  <h4 className="m-0 text-xs font-semibold text-[color:var(--portal-selected-text,#243c69)]">
                                    Pricing
                                  </h4>
                                  <div className={fieldClass}>
                                    <label
                                      className={labelClass}
                                      htmlFor={`${servicePackage.id}-currency`}
                                    >
                                      Currency
                                    </label>
                                    <FormInput
                                      id={`${servicePackage.id}-currency`}
                                      value={servicePackage.currency}
                                      onChange={(event) => {
                                        const value =
                                          event.target.value.toUpperCase()
                                        event.currentTarget.setCustomValidity(
                                          value && !isValidCurrency(value)
                                            ? "Enter a recognized three-letter currency code, such as PHP or USD"
                                            : "",
                                        )
                                        updatePackage(servicePackage.id, {
                                          currency: value,
                                        })
                                      }}
                                      pattern="[A-Z]{3}"
                                      maxLength={3}
                                      required
                                    />
                                  </div>
                                  <PriceFields
                                    idPrefix={servicePackage.id}
                                    currency={servicePackage.currency}
                                    model={servicePackage.pricingModel}
                                    amount={servicePackage.amount}
                                    billingInterval={
                                      servicePackage.billingInterval
                                    }
                                    onModelChange={(value) =>
                                      updatePackage(servicePackage.id, {
                                        pricingModel: value,
                                        ...(value === "RECURRING"
                                          ? {}
                                          : { billingInterval: null }),
                                      })
                                    }
                                    onAmountChange={(value) =>
                                      updatePackage(servicePackage.id, {
                                        amount: value,
                                      })
                                    }
                                    onBillingIntervalChange={(value) =>
                                      updatePackage(servicePackage.id, {
                                        billingInterval: value,
                                      })
                                    }
                                  />
                                </section>
                                <section
                                  className="grid gap-3 border-t border-[color:var(--portal-border,#e8ebef)] pt-4"
                                  aria-label={`Visibility and presentation for ${packageName}`}
                                >
                                  <h4 className="m-0 text-xs font-semibold text-[color:var(--portal-selected-text,#243c69)]">
                                    Visibility &amp; Presentation
                                  </h4>
                                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
                                    <label className="flex items-center gap-2">
                                      <Checkbox
                                        checked={servicePackage.isActive}
                                        onChange={(event) =>
                                          updatePackage(servicePackage.id, {
                                            isActive: event.target.checked,
                                          })
                                        }
                                      />{" "}
                                      Active
                                    </label>
                                    <label className="flex items-center gap-2">
                                      <Checkbox
                                        checked={servicePackage.isPricingPublic}
                                        onChange={(event) =>
                                          updatePackage(servicePackage.id, {
                                            isPricingPublic:
                                              event.target.checked,
                                          })
                                        }
                                      />{" "}
                                      Display pricing publicly
                                    </label>
                                    <label className="flex items-center gap-2">
                                      <Checkbox
                                        checked={servicePackage.isRecommended}
                                        onChange={(event) =>
                                          selectRecommended(
                                            servicePackage.id,
                                            event.target.checked,
                                          )
                                        }
                                      />{" "}
                                      Recommended
                                    </label>
                                  </div>
                                </section>
                              </fieldset>
                            </motion.div>
                          </>
                        )}
                      </DraggablePackageCard>
                    )
                  })}
                </Reorder.Group>
              </div>
            )}
          </fieldset>
        </SidePanelBody>
        <SidePanelFooter className="justify-between">
          <div>
            {currentStep > 0 && (
              <SidePanelButton
                variant="secondary"
                className="gap-1"
                onClick={goToPreviousStep}
                disabled={submitting}
              >
                <ChevronLeft size={14} aria-hidden="true" /> Back
              </SidePanelButton>
            )}
          </div>
          <div className="flex gap-2">
            <SidePanelButton
              variant="secondary"
              onClick={requestClose}
              disabled={submitting}
            >
              Cancel
            </SidePanelButton>
            <SidePanelButton
              type="submit"
              className="gap-1"
              disabled={
                submitting || processingImage || departments.length === 0
              }
              // "Next" becomes "Save" in the same spot, so the second click of
              // a double-click must not save.
              onClick={(event) => {
                if (currentStep === formSteps.length - 1 && event.detail > 1)
                  event.preventDefault()
              }}
            >
              {currentStep < formSteps.length - 1 ? (
                <>
                  {isEditing ? "Next" : "Continue"}{" "}
                  <ChevronRight size={14} aria-hidden="true" />
                </>
              ) : submitting ? (
                "Saving..."
              ) : isEditing ? (
                "Save Changes"
              ) : (
                "Create Service"
              )}
            </SidePanelButton>
          </div>
        </SidePanelFooter>
      </Form>
      {confirmingCancel && (
        <ConfirmationDialog
          title={isEditing ? "Discard your changes?" : "Discard this service?"}
          description={
            isEditing
              ? "Your changes to this service have not been saved."
              : "Your service has not been saved. Cancelling will discard everything entered in this form."
          }
          confirmLabel={isEditing ? "Discard changes" : "Discard service"}
          pendingLabel="Discarding..."
          cancelLabel="Keep editing"
          pending={false}
          onClose={() => setConfirmingCancel(false)}
          onConfirm={() => {
            setConfirmingCancel(false)
            panel.close()
          }}
        />
      )}
    </SidePanel>
  )
}
