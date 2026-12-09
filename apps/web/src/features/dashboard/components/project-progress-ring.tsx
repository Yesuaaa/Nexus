"use client"

import { useRef } from "react"
import { motion, useInView, useReducedMotion } from "motion/react"
import { CountUp } from "@/components/ui/count-up"

const segmentCount = 40

export function ProjectProgressRing({
  percent,
  projectName,
}: {
  percent: number
  projectName: string
}) {
  const element = useRef<HTMLDivElement>(null)
  const inView = useInView(element, { once: true })
  const reducedMotion = useReducedMotion()
  const activeSegments = Math.round((percent / 100) * segmentCount)

  return (
    <div
      ref={element}
      className="relative aspect-square w-36 max-w-full sm:w-44"
      role="progressbar"
      aria-label={`${projectName} progress`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <svg viewBox="0 0 200 200" className="size-full" aria-hidden="true">
        {Array.from({ length: segmentCount }, (_, index) => {
          const active = index < activeSegments
          return (
            <motion.rect
              key={index}
              x="96"
              y="4"
              width="8"
              height="20"
              rx="3"
              fill="currentColor"
              transform={`rotate(${index * (360 / segmentCount) - 90} 100 100)`}
              initial={{ opacity: 0.25 }}
              animate={{
                opacity: active && (inView || reducedMotion) ? 1 : 0.25,
              }}
              transition={{
                duration: reducedMotion ? 0 : 0.15,
                delay:
                  active && !reducedMotion
                    ? (index / Math.max(activeSegments, 1)) * 0.65
                    : 0,
              }}
            />
          )
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <strong className="text-4xl leading-none font-bold tracking-tight sm:text-5xl">
          <CountUp value={percent} suffix="%" />
        </strong>
        <span className="mt-1 text-xs font-medium uppercase">complete</span>
      </div>
    </div>
  )
}
