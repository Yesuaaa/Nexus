import type { ReactNode } from "react"
import { PortalLayout } from "@/components/layout/portal-layout"
import "./portal.css"

const portalAppearanceBootstrap = `try{var t=sessionStorage.getItem("nexus.auth.token");if(t&&t.trim()){var a=sessionStorage.getItem("nexus.portal.appearance");if(a==="dark"||a==="light")document.body.dataset.portalAppearance=a;}}catch{}`

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: portalAppearanceBootstrap }} />
      <PortalLayout>{children}</PortalLayout>
    </>
  )
}
