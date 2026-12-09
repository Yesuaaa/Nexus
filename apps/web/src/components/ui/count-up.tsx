"use client"

import { useEffect, useRef, useState } from "react"
import { animate, useInView, useReducedMotion } from "motion/react"

export function CountUp({
  value,
  suffix = "",
}: {
  value: number
  suffix?: string
}) {
  const reducedMotion = useReducedMotion()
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

  const formatted = value.toLocaleString("en-US") + suffix
  return (
    <span ref={element}>
      <span className="sr-only">{formatted}</span>
      <span aria-hidden="true">
        {(reducedMotion ? value : displayed).toLocaleString("en-US")}
        {suffix}
      </span>
    </span>
  )
}
