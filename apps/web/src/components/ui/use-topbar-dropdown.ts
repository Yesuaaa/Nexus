"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import {
  accountDropdownWidth,
  topbarDropdownViewportPadding,
} from "./dropdown-styles"

export function useTopbarDropdown(
  alignTo: RefObject<HTMLDivElement | null>,
  open: boolean,
) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const pointerDismissed = useRef(false)
  const [placement, setPlacement] = useState<{
    offset: number
    maxWidth: number
  } | null>(null)
  const alignToControls = useCallback((controls: HTMLDivElement) => {
    const trigger = triggerRef.current
    if (!trigger) return
    const viewportStart = topbarDropdownViewportPadding
    const viewportEnd = document.documentElement.clientWidth - viewportStart
    const accountMenuWidth = Math.min(
      accountDropdownWidth,
      viewportEnd - viewportStart,
    )
    const accountMenuEnd = Math.max(
      viewportStart + accountMenuWidth,
      Math.min(controls.getBoundingClientRect().right, viewportEnd),
    )
    setPlacement({
      offset: trigger.getBoundingClientRect().right - accountMenuEnd,
      maxWidth: accountMenuEnd - viewportStart,
    })
  }, [])

  useEffect(() => {
    const controls = alignTo.current
    if (!open || !controls) return
    const updateAlignment = () => alignToControls(controls)
    const observer = new ResizeObserver(updateAlignment)
    observer.observe(controls)
    window.addEventListener("resize", updateAlignment)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", updateAlignment)
    }
  }, [alignTo, open, alignToControls])

  return {
    triggerRef,
    placement,
    updateAlignment: () => {
      pointerDismissed.current = false
      if (alignTo.current) alignToControls(alignTo.current)
    },
    onPointerDownOutside: () => {
      pointerDismissed.current = true
    },
    onCloseAutoFocus: (event: Event) => {
      if (pointerDismissed.current) event.preventDefault()
      pointerDismissed.current = false
    },
  }
}
