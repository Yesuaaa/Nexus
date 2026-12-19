"use client"

import { useLayoutEffect, useRef } from "react"
import { LandingRevealLine } from "@/features/landing/components/landing-reveal"
import { cn } from "@/lib/utils"

export function ProjectName({
  name,
  className,
  reveal = false,
}: {
  name: string
  className?: string
  reveal?: boolean
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const canWrap = name.trim().split(/\s+/).length === 2

  useLayoutEffect(() => {
    const heading = headingRef.current
    const text = textRef.current
    if (!heading || !text) return

    const fit = () => {
      const width = heading.clientWidth
      if (!width) return
      text.style.removeProperty("--project-name-scale")
      const naturalWidth = text.scrollWidth
      if (naturalWidth > width) {
        text.style.setProperty(
          "--project-name-scale",
          String((width - 1) / naturalWidth),
        )
      }
      if (reveal && canWrap) {
        const lineHeight = Number.parseFloat(getComputedStyle(text).lineHeight)
        heading.toggleAttribute(
          "data-project-name-wrapped",
          text.clientHeight > lineHeight + 1,
        )
      }
    }

    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(heading)
    document.fonts.addEventListener("loadingdone", fit)

    return () => {
      observer.disconnect()
      document.fonts.removeEventListener("loadingdone", fit)
    }
  }, [canWrap, name, reveal])

  const label = (
    <span
      ref={textRef}
      className={cn("project-name", canWrap && "project-name--wrap")}
      title={name}
    >
      {name}
    </span>
  )

  return (
    <h2
      ref={headingRef}
      className={cn("min-w-0", className)}
      data-hero-reveal={reveal ? "" : undefined}
    >
      {reveal ? (
        <LandingRevealLine className="w-full">{label}</LandingRevealLine>
      ) : (
        label
      )}
    </h2>
  )
}
