"use client"

import Link from "next/link"
import { gsap } from "gsap"
import { useRef, type ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

function startReturnTransition(link: HTMLAnchorElement | null) {
  const root = document.documentElement
  const origin = link?.closest<HTMLElement>("[data-projects-hero-destination]")
  const navbar = document.querySelector<HTMLElement>(
    "[data-services-hero-navbar]",
  )
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
  if (
    !window.matchMedia("(min-width: 1025px)").matches ||
    !origin ||
    !navbar ||
    preference.matches ||
    root.hasAttribute("data-projects-hero-animating")
  )
    return

  const bounds = origin.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const overlay = document.createElement("div")
  overlay.dataset.projectsHeroOverlay = ""
  overlay.inert = true
  overlay.setAttribute("aria-hidden", "true")
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "59",
    pointerEvents: "none",
    clipPath: `inset(${Math.max(0, navbar.getBoundingClientRect().bottom)}px 0 0)`,
  })
  const panel = document.createElement("div")
  panel.dataset.projectsHeroMovingPanel = ""
  Object.assign(panel.style, {
    position: "absolute",
    left: `${bounds.left}px`,
    top: `${bounds.top}px`,
    width: `${bounds.width}px`,
    height: `${bounds.height}px`,
    backgroundColor: getComputedStyle(origin).backgroundColor,
    borderRadius: getComputedStyle(origin).borderRadius,
  })
  overlay.append(panel)
  const sourceStats = origin.querySelector<HTMLElement>(
    "[data-projects-hero-stats]",
  )
  const statsBounds = sourceStats?.getBoundingClientRect()
  const movingStats = sourceStats?.cloneNode(true) as HTMLElement | undefined
  if (movingStats && statsBounds) {
    Object.assign(movingStats.style, {
      position: "absolute",
      left: `${statsBounds.left}px`,
      top: `${statsBounds.top}px`,
      right: "auto",
      width: `${statsBounds.width}px`,
      maxWidth: "none",
      margin: "0",
      zIndex: "2",
    })
    overlay.append(movingStats)
  }
  const controller = new AbortController()
  let timeline: gsap.core.Timeline | undefined
  let frame = 0
  let returnCopy: HTMLElement | null = null
  let homeReveal: HTMLElement[] = []
  let homeStats: HTMLElement | null = null
  const observer = new MutationObserver(() => {
    const destination = document.querySelector<HTMLElement>(
      "[data-projects-hero-origin]",
    )
    if (!destination || frame) return
    observer.disconnect()
    frame = requestAnimationFrame(() => {
      if (!destination.isConnected) return cleanup()
      const target = destination.getBoundingClientRect()
      if (!target.width || !target.height) return cleanup()
      returnCopy = destination.querySelector<HTMLElement>(
        "[data-projects-hero-return-copy]",
      )
      homeReveal = Array.from(
        document.querySelectorAll<HTMLElement>(
          "[data-services-hero-origin] [data-projects-reveal], [data-services-hero-origin] [data-services-hero-return-reveal]",
        ),
      ).filter(
        (element) =>
          !element.closest("[data-projects-reveal]") ||
          element.hasAttribute("data-projects-reveal"),
      )
      timeline = gsap.timeline({ onComplete: cleanup })
      if (homeReveal.length)
        timeline.fromTo(
          homeReveal,
          { opacity: 0, y: 20 },
          { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" },
          0.6,
        )
      if (returnCopy)
        timeline.fromTo(
          returnCopy,
          { opacity: 0, y: 20 },
          { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" },
          0.6,
        )
      const targetStats = destination.querySelector<HTMLElement>(
        "[data-projects-hero-stats]",
      )
      if (movingStats && statsBounds && targetStats) {
        homeStats = targetStats
        gsap.set(targetStats, { visibility: "hidden" })
        const statsTarget = targetStats.getBoundingClientRect()
        timeline
          .to(
            movingStats,
            {
              x: statsTarget.left - statsBounds.left,
              y: statsTarget.top - statsBounds.top,
              width: statsTarget.width,
              duration: 0.6,
              ease: "power3.inOut",
            },
            0,
          )
          .set(movingStats, { opacity: 0 }, 0.85)
          .set(targetStats, { visibility: "visible" }, 0.85)
      } else if (movingStats) {
        timeline.to(movingStats, { opacity: 0, duration: 0.2 }, 0)
      }
      timeline
        .to(
          panel,
          {
            x: target.left - bounds.left,
            y: target.top - bounds.top,
            width: target.width,
            height: target.height,
            borderRadius: getComputedStyle(destination).borderRadius,
            duration: 0.6,
            ease: "power3.inOut",
          },
          0,
        )
        .to(panel, { opacity: 0, duration: 0.25, ease: "power2.out" }, 0.6)
      timeline.set(destination, { opacity: 1 }, 0.6)
    })
  })
  const timeout = window.setTimeout(cleanup, 3500)
  function cleanup() {
    clearTimeout(timeout)
    cancelAnimationFrame(frame)
    observer.disconnect()
    controller.abort()
    timeline?.kill()
    if (returnCopy) gsap.set(returnCopy, { clearProps: "opacity,transform" })
    if (homeReveal.length)
      gsap.set(homeReveal, { clearProps: "opacity,transform" })
    if (homeStats) gsap.set(homeStats, { clearProps: "visibility" })
    overlay.remove()
    root.removeAttribute("data-projects-hero-returning")
    root.removeAttribute("data-projects-hero-animating")
    document
      .querySelector<HTMLElement>("[data-projects-hero-origin]")
      ?.style.removeProperty("opacity")
  }
  window.addEventListener("resize", cleanup, { signal: controller.signal })
  window.addEventListener("pagehide", cleanup, { signal: controller.signal })
  window.addEventListener("popstate", cleanup, { signal: controller.signal })
  preference.addEventListener("change", cleanup, { signal: controller.signal })
  root.dataset.projectsHeroAnimating = ""
  root.dataset.projectsHeroReturning = ""
  document.body.append(overlay)
  observer.observe(document.body, { childList: true, subtree: true })
}

export function ProjectsHeroBackLink() {
  const link = useRef<HTMLAnchorElement>(null)
  return (
    <Link
      ref={link}
      href="/"
      prefetch
      className="relative z-20 mb-5 inline-flex items-center gap-2 text-xs text-white/85 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      onNavigate={() => startReturnTransition(link.current)}
    >
      <ArrowLeft size={15} aria-hidden="true" /> Go Back
    </Link>
  )
}

function startTransition(link: HTMLAnchorElement | null) {
  const root = document.documentElement
  const origin = link?.closest<HTMLElement>("[data-projects-hero-origin]")
  const navbar = document.querySelector<HTMLElement>(
    "[data-services-hero-navbar]",
  )
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
  if (
    !window.matchMedia("(min-width: 1025px)").matches ||
    !origin ||
    !navbar ||
    preference.matches ||
    root.hasAttribute("data-projects-hero-animating")
  )
    return

  const bounds = origin.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const navbarBottom = navbar.getBoundingClientRect().bottom
  const overlay = document.createElement("div")
  overlay.dataset.projectsHeroOverlay = ""
  overlay.setAttribute("aria-hidden", "true")
  overlay.inert = true
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "59",
    pointerEvents: "none",
    clipPath: `inset(${Math.max(0, navbarBottom)}px 0 0)`,
  })
  const panel = document.createElement("div")
  panel.dataset.projectsHeroMovingPanel = ""
  Object.assign(panel.style, {
    position: "absolute",
    left: `${bounds.left}px`,
    top: `${bounds.top}px`,
    width: `${bounds.width}px`,
    height: `${bounds.height}px`,
    backgroundColor: getComputedStyle(origin).backgroundColor,
    borderRadius: getComputedStyle(origin).borderRadius,
  })
  overlay.append(panel)
  const movingContent = origin.cloneNode(true) as HTMLElement
  movingContent.dataset.projectsHeroMovingContent = ""
  movingContent.querySelector("[data-projects-hero-stats]")?.remove()
  movingContent.querySelectorAll<HTMLElement>("a").forEach((anchor) => {
    anchor.style.backgroundColor = "transparent"
  })
  Object.assign(movingContent.style, {
    position: "absolute",
    left: `${bounds.left}px`,
    top: `${bounds.top}px`,
    width: `${bounds.width}px`,
    height: `${bounds.height}px`,
    margin: "0",
    transform: "none",
    opacity: "1",
    backgroundColor: "transparent",
    zIndex: "1",
  })
  overlay.append(movingContent)
  const sourceStats = origin.querySelector<HTMLElement>(
    "[data-projects-hero-stats]",
  )
  const statsBounds = sourceStats?.getBoundingClientRect()
  const movingStats = sourceStats?.cloneNode(true) as HTMLElement | undefined
  if (movingStats && statsBounds) {
    Object.assign(movingStats.style, {
      position: "absolute",
      left: `${statsBounds.left}px`,
      top: `${statsBounds.top}px`,
      right: "auto",
      width: `${statsBounds.width}px`,
      maxWidth: "none",
      margin: "0",
      zIndex: "2",
    })
    overlay.append(movingStats)
  }
  const sourceValues =
    sourceStats?.querySelectorAll<HTMLElement>("[data-stat-value]")
  const movingValues =
    movingStats?.querySelectorAll<HTMLElement>("[data-stat-value]")
  const statsObserver = new MutationObserver(() => {
    sourceValues?.forEach((value, index) => {
      if (movingValues?.[index])
        movingValues[index].textContent = value.textContent
    })
  })
  if (sourceStats)
    statsObserver.observe(sourceStats, {
      subtree: true,
      childList: true,
      characterData: true,
    })
  const controller = new AbortController()
  let timeline: gsap.core.Timeline | undefined
  let frame = 0
  let targetStatsForCleanup: HTMLElement | null = null
  const observer = new MutationObserver(() => {
    const destination = document.querySelector<HTMLElement>(
      "[data-projects-hero-destination]",
    )
    if (!destination || frame) return
    observer.disconnect()
    frame = requestAnimationFrame(() => {
      if (!destination.isConnected) return cleanup()
      const target = destination.getBoundingClientRect()
      timeline = gsap.timeline({ onComplete: cleanup })
      timeline.to(
        movingContent,
        { opacity: 0, duration: 0.3, ease: "power2.out" },
        0,
      )
      const targetStats = destination.querySelector<HTMLElement>(
        "[data-projects-hero-stats]",
      )
      statsObserver.disconnect()
      if (movingStats && statsBounds && targetStats) {
        targetStatsForCleanup = targetStats
        gsap.set(targetStats, { visibility: "hidden" })
        const statsTarget = targetStats.getBoundingClientRect()
        const targetValues =
          targetStats.querySelectorAll<HTMLElement>("[data-stat-value]")
        movingValues?.forEach((value, index) => {
          const count = { value: Number(value.textContent) || 0 }
          const targetValue = Number(targetValues[index]?.textContent) || 0
          timeline?.to(
            count,
            {
              value: targetValue,
              duration: 0.6,
              ease: "power3.out",
              onUpdate: () => {
                value.textContent = String(Math.round(count.value))
              },
            },
            0,
          )
        })
        timeline
          .to(
            movingStats,
            {
              x: statsTarget.left - statsBounds.left,
              y: statsTarget.top - statsBounds.top,
              width: statsTarget.width,
              duration: 0.6,
              ease: "power3.inOut",
            },
            0,
          )
          .set(movingStats, { opacity: 0 }, 0.85)
          .set(targetStats, { visibility: "visible" }, 0.85)
      } else if (movingStats) {
        timeline.to(movingStats, { opacity: 0, duration: 0.2 }, 0)
      }
      const heading = destination.querySelector<HTMLElement>(
        "[data-projects-reveal]",
      )
      if (heading)
        timeline.fromTo(
          heading,
          { opacity: 0, y: 20 },
          { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" },
          0.6,
        )
      timeline
        .to(
          panel,
          {
            x: target.left - bounds.left,
            y: target.top - bounds.top,
            width: target.width,
            height: target.height,
            borderRadius: getComputedStyle(destination).borderRadius,
            duration: 0.6,
            ease: "power3.inOut",
          },
          0,
        )
        .set(root, { "--projects-hero-destination-opacity": 1 }, 0.6)
        .to(panel, { opacity: 0, duration: 0.25, ease: "power2.out" }, 0.6)
    })
  })
  const timeout = window.setTimeout(cleanup, 3500)
  function cleanup() {
    window.clearTimeout(timeout)
    cancelAnimationFrame(frame)
    observer.disconnect()
    statsObserver.disconnect()
    controller.abort()
    timeline?.kill()
    if (sourceStats) gsap.set(sourceStats, { clearProps: "visibility" })
    if (targetStatsForCleanup)
      gsap.set(targetStatsForCleanup, { clearProps: "visibility" })
    overlay.remove()
    root.removeAttribute("data-projects-hero-animating")
    root.style.removeProperty("--projects-hero-destination-opacity")
  }
  window.addEventListener("resize", cleanup, { signal: controller.signal })
  window.addEventListener("pagehide", cleanup, { signal: controller.signal })
  window.addEventListener("popstate", cleanup, { signal: controller.signal })
  preference.addEventListener("change", cleanup, { signal: controller.signal })
  root.dataset.projectsHeroAnimating = ""
  if (movingStats && sourceStats)
    gsap.set(sourceStats, { visibility: "hidden" })
  document.body.append(overlay)
  observer.observe(document.body, { childList: true, subtree: true })
}

export function ProjectsHeroLink({
  children,
  className,
  label,
}: {
  children?: ReactNode
  className: string
  label?: string
}) {
  const link = useRef<HTMLAnchorElement>(null)
  return (
    <Link
      ref={link}
      href="/explore/projects"
      prefetch
      className={className}
      aria-label={label}
      onNavigate={() => startTransition(link.current)}
    >
      {children}
    </Link>
  )
}
