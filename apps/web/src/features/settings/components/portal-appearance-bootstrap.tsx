"use client"

const bootstrap = `
  try {
    const token = sessionStorage.getItem("nexus.auth.token")
    if (token?.trim()) {
      const appearance = sessionStorage.getItem("nexus.portal.appearance")
      if (appearance === "dark" || appearance === "light") {
        document.body.dataset.portalAppearance = appearance
      }
    }
  } catch {}
`

export function PortalAppearanceBootstrap({ nonce }: { nonce?: string }) {
  return (
    // The HTML parser applies the theme on a full load. PortalLayout's layout
    // effect applies it on client navigation, where this script is inert.
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      nonce={nonce}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: bootstrap }}
    />
  )
}
