import type { PillTone } from "@/components/ui/pill"
/** Peso amount; refunds are negative and read as "-₱500.00". */
export function money(value: string) {
  const amount = Number(value)
  return `${amount < 0 ? "-" : ""}₱${Math.abs(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export const day = (value: string, timeZone = "UTC") =>
  new Date(value).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  })

export function invoiceStatus(status: string): {
  label: string
  tone: PillTone
} {
  switch (status) {
    case "PAID":
      return { label: "Paid", tone: "success" }
    case "ISSUED":
      return { label: "Issued", tone: "info" }
    case "OVERDUE":
      return { label: "Overdue", tone: "danger" }
    case "PARTIALLY_PAID":
      return { label: "Partially paid", tone: "warning" }
    case "DRAFT":
      return { label: "Draft", tone: "neutral" }
    case "CANCELLED":
      return { label: "Cancelled", tone: "neutral" }
    default:
      return { label: status, tone: "neutral" }
  }
}

const expenseCategoryTones = new Map<string, PillTone>([
  ["advertising", "brand"],
  ["production", "warning"],
  ["software", "info"],
  ["hosting", "success"],
  ["operations", "info"],
])

export function expenseCategoryTone(category: string): PillTone {
  return expenseCategoryTones.get(category.trim().toLowerCase()) ?? "neutral"
}
