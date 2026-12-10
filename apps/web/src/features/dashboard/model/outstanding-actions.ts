type Action = {
  id: string
  requestId: string | null
  destination?: string | null
  deadline?: string | null
}

/** Only portal pages the API is expected to send clients to. */
export function validActionDestination(value: unknown) {
  return (
    value == null ||
    (typeof value === "string" &&
      /^(\/projects\/[\w%.~-]+\/deliverables\/[\w%.~-]+|\/billing-logs\?invoice=[\w%.~-]+)$/.test(
        value,
      ))
  )
}

/** Opens the place where the action can be completed, not a general list. */
export function actionLink({ id, requestId, destination }: Action) {
  const kind = id.slice(0, id.indexOf(":"))
  const label =
    kind === "invoice"
      ? "View invoice"
      : destination
        ? "Open deliverable"
        : kind === "payment"
          ? "View payment request"
          : kind === "quotation"
            ? "View quote request"
            : "View request"
  if (destination) return { href: destination, label }
  if (!requestId) return { href: "/service-requests", label }
  // Quotations, agreements, payments and requested files are handled in the
  // request's conversation.
  const page = ["requirement", "quotation", "agreement", "payment"].includes(
    kind,
  )
    ? "/messages"
    : "/service-requests"
  return { href: `${page}?request=${encodeURIComponent(requestId)}`, label }
}

/**
 * When the list is next out of date. An invoice stays on it after its due date,
 * so only deadlines that remove an action count.
 */
export function nextActionExpiry(actions: Action[]) {
  return actions.reduce(
    (earliest, { id, deadline }) =>
      deadline && !id.startsWith("invoice:")
        ? Math.min(earliest, Date.parse(deadline))
        : earliest,
    Infinity,
  )
}
