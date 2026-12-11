import { headers } from "next/headers"
import type { ReactNode } from "react"
import { PortalLayout } from "@/components/layout/portal-layout"
import { PortalAppearanceBootstrap } from "@/features/settings/components/portal-appearance-bootstrap"
import "./portal.css"

export default async function Layout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined
  return (
    <>
      <PortalAppearanceBootstrap nonce={nonce} />
      <PortalLayout>{children}</PortalLayout>
    </>
  )
}
