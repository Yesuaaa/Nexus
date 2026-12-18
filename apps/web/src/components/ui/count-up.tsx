"use client"

import { useEffect, useRef, useState } from "react"
import { animate, useInView } from "motion/react"
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion"

export function CountUp({
  value,
  suffix = "",
  minimumIntegerDigits,
}: {
  value: number
  suffix?: string
  minimumIntegerDigits?: number
}) {
  const reducedMotion = usePrefersReducedMotion()
  const element = useRef<HTMLSpanElement>(null)
  const inView = useInView(element, { once: true })
  const current = useRef(0)
  const [displayed, setDisplayed] = useState(0)

  useEffect(() => {
    if (reducedMotion || !inView) return

    const controls = animate(current.current, value, {
      duration: 0.8,
      ease: "easeOut",
      onUpdate: (next) => {
        current.current = next
        setDisplayed(Math.round(next))
      },
    })
    return () => controls.stop()
  }, [value, reducedMotion, inView])

  const format = (number: number) =>
    number.toLocaleString("en-US", { minimumIntegerDigits }) + suffix
  return (
    <span ref={element}>
      <span className="sr-only motion-reduce:not-sr-only [@media(scripting:none)]:not-sr-only">
        {format(value)}
      </span>
      <span
        aria-hidden="true"
        className="motion-reduce:hidden [@media(scripting:none)]:hidden"
      >
        {format(reducedMotion ? value : displayed)}
      </span>
    </span>
  )
}
