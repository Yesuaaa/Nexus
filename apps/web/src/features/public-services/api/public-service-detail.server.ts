import { cache } from "react"
import type { PublicService } from "../model/types"

/**
 * Reads a public service from the server. `forwardedFor` is the visitor's
 * X-Forwarded-For value, passed on as the /api proxy does so the API's
 * per-visitor rate limit does not count every visitor as this server.
 * Cached per request, so the page and its title share one read.
 */
export const readPublicService = cache(async function readPublicService(
  id: string,
  forwardedFor?: string | null,
): Promise<
  | { status: "available"; service: PublicService }
  | { status: "missing" }
  | { status: "unavailable" }
> {
  const apiOrigin = (
    process.env.API_PROXY_TARGET || "http://localhost:3001"
  ).replace(/\/$/, "")
  try {
    const response = await fetch(
      `${apiOrigin}/api/public/services/${encodeURIComponent(id)}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
        headers: forwardedFor ? { "x-forwarded-for": forwardedFor } : {},
      },
    )
    if (response.status === 404) return { status: "missing" }
    if (!response.ok) return { status: "unavailable" }
    const { service } = (await response.json()) as { service: PublicService }
    return { status: "available", service }
  } catch {
    return { status: "unavailable" }
  }
})
