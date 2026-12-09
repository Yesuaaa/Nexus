import type { ReactNode } from "react"
import { headers } from "next/headers"
import { PortalLayout } from "@/components/layout/portal-layout"
import "./portal.css"

const portalAppearanceBootstrap = `try{var t=sessionStorage.getItem("nexus.auth.token");if(t&&t.trim()){var a=sessionStorage.getItem("nexus.portal.appearance");if(a==="dark"||a==="light")document.body.dataset.portalAppearance=a;}}catch{}`

export default async function Layout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined
  return (
    <>
      <script
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: portalAppearanceBootstrap }}
      />
      <PortalLayout>{children}</PortalLayout>
    </>
  )
}
