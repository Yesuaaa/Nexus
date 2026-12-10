"use client"

import Lenis from "lenis"
import "lenis/dist/lenis.css"
import { useEffect } from "react"

export function LandingSmoothScroll() {
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1025px)")
    let lenis: Lenis | undefined

    const updateScroll = () => {
      lenis?.destroy()
      lenis = undefined
      if (!desktop.matches) return
      lenis = new Lenis({
        autoRaf: true,
        allowNestedScroll: true,
        anchors: true,
        respectReducedMotion: true,
        stopInertiaOnNavigate: true,
      })
    }

    updateScroll()
    desktop.addEventListener("change", updateScroll)
    return () => {
      desktop.removeEventListener("change", updateScroll)
      lenis?.destroy()
    }
  }, [])

  return null
}
