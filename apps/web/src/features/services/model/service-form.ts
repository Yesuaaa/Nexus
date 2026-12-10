import type {
  Service,
  ServiceIconKey,
  ServiceInput,
  ServicePackage,
  ServicePackageInput,
} from "../api/services-api"

export type BenefitDraft = {
  id: string
  title: string
  description: string
}

export type PackageDraft = Omit<
  ServicePackage,
  "amount" | "createdAt" | "updatedAt"
> & {
  amount: string
  features: string[]
  isNew?: boolean
}

/** What the service form holds, as typed. The image is kept separately. */
export type ServiceFormValues = {
  name: string
  description: string
  iconKey: ServiceIconKey
  departmentIds: string[]
  imageAltText: string
  clientRequirements: string
  requiresConsultation: boolean
  requiresAgreement: boolean
  requiresPayment: boolean
  requiresQuotationApproval: boolean
  consultationNotes: string
  keyBenefits: BenefitDraft[]
  packages: PackageDraft[]
}

/** The form's fields as the API receives them. */
export type ServiceFields = Pick<ServiceInput, keyof ServiceFormValues>

export function newPackage(index: number): PackageDraft {
  return {
    id: `new-${crypto.randomUUID()}`,
    name: "",
    description: "",
    includedFeatures: [],
    features: [""],
    pricingModel: "CUSTOM_QUOTE",
    currency: "PHP",
    amount: "",
    billingInterval: null,
    isPricingPublic: true,
    isActive: true,
    displayOrder: index,
    isRecommended: false,
    isNew: true,
  }
}

function byDisplayOrder(
  a: { displayOrder: number; name: string },
  b: { displayOrder: number; name: string },
) {
  return a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)
}

function packageDrafts(service: Service | null): PackageDraft[] {
  if (service?.packages.length)
    return [...service.packages].sort(byDisplayOrder).map((item) => ({
      ...item,
      amount: item.amount ?? "",
      features: item.includedFeatures.length
        ? [...item.includedFeatures]
        : [""],
    }))

  const draft = newPackage(0)
  if (!service) return [draft]

  const template = service.pricingTemplate
  return [
    {
      ...draft,
      name: "Standard service",
      description: service.description.slice(0, 500),
      pricingModel: template?.pricingModel ?? draft.pricingModel,
      currency: template?.currency ?? draft.currency,
      amount: template?.amount ?? draft.amount,
      billingInterval: template?.billingInterval ?? draft.billingInterval,
      isPricingPublic: template?.isPublic ?? draft.isPricingPublic,
    },
  ]
}

/** The form for a saved service, or a blank one. */
export function serviceFormValues(service: Service | null): ServiceFormValues {
  return {
    name: service?.name ?? "",
    description: service?.description ?? "",
    iconKey: service?.iconKey ?? "sparkles",
    departmentIds: service?.departments.map(({ id }) => id) ?? [],
    imageAltText: service?.imageAltText ?? "",
    clientRequirements: service?.clientRequirements.join("\n") ?? "",
    requiresConsultation: service?.requiresConsultation ?? false,
    requiresAgreement: service?.requiresAgreement ?? true,
    requiresPayment: service?.requiresPayment ?? true,
    requiresQuotationApproval: service?.requiresQuotationApproval ?? false,
    consultationNotes: service?.consultationNotes ?? "",
    keyBenefits:
      service?.keyBenefits.map(({ id, title, description }) => ({
        id,
        title,
        description,
      })) ?? [],
    packages: packageDrafts(service),
  }
}

export function requirementLines(value: string) {
  return value
    .split("\n")
    .map((requirement) => requirement.trim())
    .filter(Boolean)
}

function packageInput(draft: PackageDraft): ServicePackageInput {
  return {
    ...(draft.isNew ? {} : { id: draft.id }),
    name: draft.name.trim(),
    description: draft.description.trim(),
    includedFeatures: draft.features
      .map((feature) => feature.trim())
      .filter(Boolean),
    pricingModel: draft.pricingModel,
    currency: draft.currency,
    amount: draft.pricingModel === "CUSTOM_QUOTE" ? null : Number(draft.amount),
    billingInterval:
      draft.pricingModel === "RECURRING" ? draft.billingInterval : null,
    isPricingPublic: draft.isPricingPublic,
    isActive: draft.isActive,
    displayOrder: draft.displayOrder,
    isRecommended: draft.isRecommended,
  }
}

export function serviceFields(
  values: ServiceFormValues,
  hasImage: boolean,
): ServiceFields {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    iconKey: values.iconKey,
    departmentIds: values.departmentIds,
    imageAltText: hasImage ? values.imageAltText.trim() : null,
    clientRequirements: requirementLines(values.clientRequirements),
    requiresConsultation: values.requiresConsultation,
    requiresAgreement: values.requiresAgreement,
    requiresPayment: values.requiresPayment,
    requiresQuotationApproval: values.requiresQuotationApproval,
    consultationNotes: values.requiresConsultation
      ? values.consultationNotes.trim() || null
      : null,
    keyBenefits: values.keyBenefits.map(({ title, description }) => ({
      title: title.trim(),
      description: description.trim(),
    })),
    packages: values.packages.map(packageInput),
  }
}

function sameField(
  field: keyof ServiceFields,
  first: ServiceFields,
  second: ServiceFields,
) {
  const key = (fields: ServiceFields) =>
    JSON.stringify(
      field === "departmentIds"
        ? [...fields.departmentIds].sort()
        : fields[field],
    )
  return key(first) === key(second)
}

const fieldLabels: Record<keyof ServiceFields, string> = {
  name: "name",
  description: "description",
  iconKey: "icon",
  departmentIds: "departments",
  imageAltText: "image text",
  clientRequirements: "client requirements",
  requiresConsultation: "consultation",
  requiresAgreement: "agreement",
  requiresPayment: "payment",
  requiresQuotationApproval: "quotation approval",
  consultationNotes: "consultation notes",
  keyBenefits: "key benefits",
  packages: "packages",
}
const fieldNames = Object.keys(fieldLabels) as (keyof ServiceFields)[]

/** Only the fields that differ from the saved service (or from a blank form). */
export function changedServiceFields(
  saved: Service | null,
  fields: ServiceFields,
): Partial<ServiceFields> {
  const before = serviceFields(
    serviceFormValues(saved),
    Boolean(saved?.imageUrl),
  )
  return Object.fromEntries(
    fieldNames
      .filter((field) => !sameField(field, before, fields))
      .map((field) => [field, fields[field]]),
  )
}

const packageFields = [
  "name",
  "description",
  "features",
  "pricingModel",
  "currency",
  "amount",
  "billingInterval",
  "isPricingPublic",
  "isActive",
  "displayOrder",
  "isRecommended",
] as const satisfies (keyof PackageDraft)[]

function packageChanges(
  typed: PackageDraft,
  before: PackageDraft,
): Partial<PackageDraft> {
  return Object.fromEntries(
    packageFields
      .filter(
        (field) =>
          JSON.stringify(typed[field]) !== JSON.stringify(before[field]),
      )
      .map((field) => [field, typed[field]]),
  )
}

function mergePackages(
  typed: PackageDraft[],
  before: PackageDraft[],
  latest: PackageDraft[],
): PackageDraft[] {
  const find = (list: PackageDraft[], id: string) =>
    list.find((item) => item.id === id)
  const contents = (item: PackageDraft) =>
    JSON.stringify(packageInput({ ...item, isNew: true }))

  const added = latest.filter((item) => !item.isNew && !find(before, item.id))
  const merged = typed.flatMap((item): PackageDraft[] => {
    const original = find(before, item.id)
    // Added here. Skip it when an earlier save already created it.
    if (!original || original.isNew)
      return added.some((other) => contents(other) === contents(item))
        ? []
        : [item]
    const changes = packageChanges(item, original)
    const current = find(latest, item.id)
    if (current) return [{ ...current, ...changes }]
    // Removed by someone else: keep it only when it was edited here.
    return Object.keys(changes).length ? [{ ...item, isNew: true }] : []
  })

  const choseRecommended = typed.some(
    (item) =>
      item.isRecommended !== (find(before, item.id)?.isRecommended ?? false),
  )
  const recommendedId = typed.find((item) => item.isRecommended)?.id
  return [...merged, ...added]
    .map((item) =>
      choseRecommended
        ? { ...item, isRecommended: item.id === recommendedId }
        : item,
    )
    .sort(byDisplayOrder)
}

/**
 * Carries what was typed over to the latest saved service. Fields nobody
 * touched here show the latest value; `conflicts` names the ones changed on
 * both sides, where the typed value is kept.
 */
export function rebaseServiceForm(
  typed: ServiceFormValues,
  saved: Service,
  latest: Service,
): { values: ServiceFormValues; conflicts: string[] } {
  const before = serviceFormValues(saved)
  const values = serviceFormValues(latest)
  const typedFields = serviceFields(typed, true)
  const beforeFields = serviceFields(before, true)
  const latestFields = serviceFields(values, true)
  const conflicts: string[] = []

  for (const field of fieldNames) {
    if (sameField(field, typedFields, beforeFields)) continue
    if (
      !sameField(field, latestFields, beforeFields) &&
      !sameField(field, latestFields, typedFields)
    )
      conflicts.push(fieldLabels[field])
    Object.assign(values, {
      [field]:
        field === "packages"
          ? mergePackages(typed.packages, before.packages, values.packages)
          : typed[field],
    })
  }
  return { values, conflicts }
}
