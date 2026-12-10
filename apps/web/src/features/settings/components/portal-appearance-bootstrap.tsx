"use client"

import { useLayoutEffect, useRef } from "react"
import {
  PORTAL_APPEARANCE_KEY,
  readCachedAppearance,
} from "../model/appearance-storage"

const darkAppearanceQuery = "(prefers-color-scheme: dark)"

function appearanceScript(useParentScope: boolean) {
  return `
    (() => {
      const scoped = ${useParentScope}
      const target = scoped ? document.currentScript?.parentElement : document.body
      if (!target) return
      let appearance
      try {
        if (sessionStorage.getItem("nexus.auth.token")?.trim()) {
          appearance = sessionStorage.getItem(${JSON.stringify(PORTAL_APPEARANCE_KEY)})
        }
      } catch {}
      if (appearance === "dark" || appearance === "light") {
        target.dataset.portalAppearance = appearance
      } else if (scoped) {
        target.dataset.portalAppearance = matchMedia(${JSON.stringify(darkAppearanceQuery)}).matches ? "dark" : "light"
      }
    })()
  `
}

export function PortalAppearanceBootstrap({
  nonce,
  scope = "body",
}: {
  nonce?: string
  scope?: "body" | "parent"
}) {
  const script = useRef<HTMLScriptElement>(null)

  useLayoutEffect(() => {
    if (scope !== "parent") return
    const target = script.current?.parentElement
    if (!target) return
    const colorScheme = matchMedia(darkAppearanceQuery)
    const applyAppearance = () => {
      target.dataset.portalAppearance =
        readCachedAppearance() ?? (colorScheme.matches ? "dark" : "light")
    }

    applyAppearance()
    colorScheme.addEventListener("change", applyAppearance)
    return () => colorScheme.removeEventListener("change", applyAppearance)
  }, [scope])

  return (
    // The HTML parser applies the theme on a full load. Layout effects apply
    // it on client navigation, where the inline script is inert.
    <script
      ref={script}
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      nonce={nonce}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: appearanceScript(scope === "parent") }}
    />
  )
}
