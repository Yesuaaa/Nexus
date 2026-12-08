export type DeductionRule = {
  basis: "MONTHLY" | "PER_CUTOFF"
  allocation: "BOTH_CUTOFFS" | "FIRST_CUTOFF_ONLY" | "SECOND_CUTOFF_ONLY"
  proration: "PRORATABLE" | "NON_PRORATABLE"
  legalBasis: string
  authorizationReference: string
  recipient: string
  authorizationStatus: "AUTHORIZED" | "REVOKED"
  authorizedFrom: string
  authorizedThrough: string | null
  allowPartial: boolean
  allowCarryForward: boolean
}

const fields = [
  "basis",
  "allocation",
  "proration",
  "legalBasis",
  "authorizationReference",
  "recipient",
  "authorizationStatus",
  "authorizedFrom",
  "authorizedThrough",
  "allowPartial",
  "allowCarryForward",
]

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false
  const date = new Date(value + "T00:00:00Z")
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}

function validText(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 250 &&
    !value.includes("\u0000")
  )
}

export function parseDeductionRule(value: unknown): DeductionRule | null {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    Object.keys(value).length !== fields.length ||
    fields.some((field) => !Object.hasOwn(value, field))
  )
    return null
  const rule = value as Record<string, unknown>
  if (
    (rule.basis !== "MONTHLY" && rule.basis !== "PER_CUTOFF") ||
    (rule.allocation !== "BOTH_CUTOFFS" &&
      rule.allocation !== "FIRST_CUTOFF_ONLY" &&
      rule.allocation !== "SECOND_CUTOFF_ONLY") ||
    (rule.proration !== "PRORATABLE" && rule.proration !== "NON_PRORATABLE") ||
    !validText(rule.legalBasis) ||
    !validText(rule.authorizationReference) ||
    !validText(rule.recipient) ||
    (rule.authorizationStatus !== "AUTHORIZED" &&
      rule.authorizationStatus !== "REVOKED") ||
    !validDate(rule.authorizedFrom) ||
    (rule.authorizedThrough !== null &&
      (!validDate(rule.authorizedThrough) ||
        rule.authorizedThrough < rule.authorizedFrom)) ||
    typeof rule.allowPartial !== "boolean" ||
    typeof rule.allowCarryForward !== "boolean"
  )
    return null
  return {
    basis: rule.basis,
    allocation: rule.allocation,
    proration: rule.proration,
    legalBasis: rule.legalBasis.trim(),
    authorizationReference: rule.authorizationReference.trim(),
    recipient: rule.recipient.trim(),
    authorizationStatus: rule.authorizationStatus,
    authorizedFrom: rule.authorizedFrom,
    authorizedThrough: rule.authorizedThrough,
    allowPartial: rule.allowPartial,
    allowCarryForward: rule.allowCarryForward,
  }
}

export function planDeductionCollections(
  available: bigint,
  deductions: {
    scheduled: bigint
    allowPartial: boolean
    allowCarryForward: boolean
  }[],
) {
  const total = deductions.reduce((sum, { scheduled }) => sum + scheduled, 0n)
  const availablePay = available > 0n ? available : 0n
  const affordable = total <= availablePay
  const competing =
    deductions.filter(({ scheduled }) => scheduled > 0n).length > 1
  return deductions.map(({ scheduled, allowPartial, allowCarryForward }) => {
    const collected = affordable
      ? scheduled
      : !competing && allowPartial && scheduled > 0n
        ? availablePay
        : 0n
    return {
      scheduled,
      collected,
      outstanding: scheduled - collected,
      carryForwardEligible: allowCarryForward && scheduled > collected,
    }
  })
}
