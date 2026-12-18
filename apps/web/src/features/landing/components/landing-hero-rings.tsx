import type { CSSProperties } from "react"

const ringCount = 10

export function LandingHeroRings({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      data-hero-rings
      className={`group/hero-rings relative block shrink-0 ${className}`}
    >
      {Array.from({ length: ringCount }, (_, index) => (
        <span
          key={index}
          data-hero-ring
          className="absolute inset-y-0 w-[41%] rounded-[50%] border-[max(1.5px,0.028em)] transition-transform duration-500 ease-out motion-safe:group-hover/hero-rings:-skew-x-[17deg]"
          style={
            {
              left: `${(index * 59) / (ringCount - 1)}%`,
              borderColor: `color-mix(in srgb, var(--landing-action), var(--landing-highlight) ${(index * 75) / (ringCount - 1)}%)`,
              "--ring-delay": `${index * 24}ms`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  )
}
