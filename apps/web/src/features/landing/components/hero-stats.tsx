"use client"

import { useEffect, useRef } from "react"
import { animate } from "motion"
import type { AnimationPlaybackControls } from "motion/react"
import { cubicOut } from "@/lib/animation-easing"
import { Building2, FolderKanban, Layers3 } from "lucide-react"

const statIcons = [FolderKanban, Building2, Layers3]

export function HeroStats({
  stats,
  centered = false,
}: {
  stats: { value: number; label: string }[]
  centered?: boolean
}) {
  const statsRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const container = statsRef.current
    if (!container) return

    const values = Array.from(
      container.querySelectorAll<HTMLElement>("[data-stat-value]"),
    )
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches

    const showFinalValues = () => {
      values.forEach((element, index) => {
        element.textContent = String(stats[index].value)
      })
    }

    if (
      reducedMotion ||
      (centered &&
        document.documentElement.hasAttribute("data-projects-hero-animating"))
    ) {
      showFinalValues()
      return
    }

    let visible = false
    let played = false
    const animations: AnimationPlaybackControls[] = []
    const returningFromServices =
      !centered &&
      document.documentElement.hasAttribute("data-services-hero-returning")
    if (returningFromServices)
      values.forEach((element) => {
        element.textContent = "0"
      })
    const play = () => {
      if (
        played ||
        !visible ||
        container.closest("[inert]") ||
        (returningFromServices &&
          document.documentElement.hasAttribute("data-services-hero-returning"))
      )
        return
      played = true
      values.forEach((element, index) => {
        const { value } = stats[index]
        animations.push(
          animate(0, value, {
            duration: 1.4,
            delay: index * 0.12,
            ease: cubicOut,
            onUpdate: (count) => {
              element.textContent = String(Math.round(count))
            },
          }),
        )
      })
      observer.disconnect()
      loaderObserver.disconnect()
      returnObserver.disconnect()
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        play()
      },
      { threshold: 0.4 },
    )
    const loaderObserver = new MutationObserver(play)
    const returnObserver = new MutationObserver(play)
    if (returningFromServices)
      returnObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-services-hero-returning"],
      })
    const loader = container.closest("[inert]")
    if (loader)
      loaderObserver.observe(loader, {
        attributes: true,
        attributeFilter: ["inert"],
      })
    observer.observe(container)
    return () => {
      observer.disconnect()
      loaderObserver.disconnect()
      returnObserver.disconnect()
      animations.forEach((animation) => animation.stop())
    }
  }, [stats, centered])

  return (
    <ul
      ref={statsRef}
      data-projects-hero-stats
      aria-label="Project showcase at a glance"
      className={`${centered ? "relative mt-8 w-full max-w-[480px]" : "absolute top-6 right-6 left-6 sm:top-8 sm:right-8 sm:left-8"} z-20 grid grid-cols-3 list-none gap-4 p-0 sm:gap-6`}
    >
      {stats.map(({ value, label }, index) => {
        const Icon = statIcons[index]
        return (
          <li
            key={label}
            className="flex min-w-0 flex-col items-center text-center"
          >
            <span aria-hidden="true" className="flex items-center gap-2">
              {Icon && (
                <Icon size={20} strokeWidth={1.6} className="text-white/75" />
              )}
              <span
                className="text-[clamp(24px,2.5vw,34px)] leading-tight font-semibold tracking-[-0.04em] text-white [font-variant-numeric:tabular-nums]"
                data-stat-value
              >
                {value}
              </span>
            </span>
            <span className="sr-only">{value} </span>
            <span className="mt-1 block text-xs leading-snug font-medium text-white/85 sm:text-sm">
              {label}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
