import type { CSSProperties, ReactNode } from "react"
import "./landing-reveal-line.css"

export function LandingRevealLine({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  return (
    <span className={className} data-reveal-mask>
      <span
        data-reveal-line
        style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}
      >
        {children}
      </span>
    </span>
  )
}
