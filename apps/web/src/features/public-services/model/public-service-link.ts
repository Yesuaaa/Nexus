import type { PublicService } from "./types"

export function publicServicePath(service: Pick<PublicService, "slug">) {
  return "/explore/services/" + encodeURIComponent(service.slug)
}
