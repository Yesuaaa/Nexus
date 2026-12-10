import type { ServiceRequest } from "../../generated/prisma/client.js"

export function bookedFixedPrice(
  request: Pick<
    ServiceRequest,
    "pricingModel" | "quotedPrice" | "agreedPrice" | "currency"
  >,
) {
  if (request.pricingModel !== "FIXED") return null
  const price = request.quotedPrice ?? request.agreedPrice
  return price === null
    ? null
    : { amount: price.toFixed(2), currency: request.currency || "PHP" }
}
