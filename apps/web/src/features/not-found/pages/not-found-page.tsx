import { headers } from "next/headers"
import { FullPageError } from "@/components/ui/full-page-error"
import { PortalAppearanceBootstrap } from "@/features/settings/components/portal-appearance-bootstrap"
import { NotFoundHomeLink } from "../components/not-found-home-link"

export async function NotFoundPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined

  return (
    <div suppressHydrationWarning>
      <PortalAppearanceBootstrap nonce={nonce} scope="parent" />
      <FullPageError
        code={404}
        title="Page not found"
        description="The page you are looking for may have moved, or the link is incorrect. Check the address or head back to your dashboard."
        action={<NotFoundHomeLink />}
      />
    </div>
  )
}
