const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{4,64}$/

export type MobilePaymentReturnDescriptor =
  | {
      kind: "invoice"
      invoiceId: string
      appUrl: string
      webUrl: string
    }
  | {
      kind: "workflow"
      requestId: string
      result: "success" | "cancelled"
      appUrl: string
      webUrl: string
    }

function cleanId(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  return SAFE_ID_PATTERN.test(trimmed) ? trimmed : null
}

/**
 * Strictly allowlists and constructs the Converyn mobile app return deep link
 * and corresponding web fallback URL. Never trusts or encodes payment settlement.
 */
export function buildMobilePaymentReturn(params: {
  kind?: string | null
  invoice?: string | null
  request?: string | null
  result?: string | null
}): MobilePaymentReturnDescriptor | null {
  if (params.kind === "invoice") {
    const invoiceId = cleanId(params.invoice)
    if (!invoiceId) return null
    const encoded = encodeURIComponent(invoiceId)
    return {
      kind: "invoice",
      invoiceId,
      appUrl: `nexus://payment-return?kind=invoice&invoice=${encoded}`,
      webUrl: `/billing-logs?invoice=${encoded}`,
    }
  }

  if (params.kind === "workflow") {
    const requestId = cleanId(params.request)
    const result =
      params.result === "success" || params.result === "cancelled"
        ? params.result
        : null
    if (!requestId || !result) return null
    const encoded = encodeURIComponent(requestId)
    return {
      kind: "workflow",
      requestId,
      result,
      appUrl: `nexus://payment-return?kind=workflow&request=${encoded}&result=${result}`,
      webUrl: `/messages?scope=service&request=${encoded}&xendit=${result}`,
    }
  }

  return null
}
