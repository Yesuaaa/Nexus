"use client"

import { useEffect, useRef, useState } from "react"
import { animate, useInView, useReducedMotion } from "motion/react"

export function CountUp({
  value,
  suffix = "",
  minimumIntegerDigits,
}: {
  value: number
  suffix?: string
  minimumIntegerDigits?: number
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

  const format = (number: number) =>
    number.toLocaleString("en-US", { minimumIntegerDigits }) + suffix
  return (
    <span ref={element}>
      <span className="sr-only">{format(value)}</span>
      <span aria-hidden="true">
        {format(reducedMotion ? value : displayed)}
      </span>
    </span>
  )
}
