import type { ComponentProps } from "react"
import { SimpleAccordion } from "@/components/ui/simple-accordion"
import { cn } from "@/lib/utils"
import { LandingRevealLine } from "./landing-reveal"

export function LandingAccordionSection({
  id,
  title,
  items,
  defaultOpenId,
  className,
}: Pick<ComponentProps<typeof SimpleAccordion>, "items" | "defaultOpenId"> & {
  id: string
  title: string
  className?: string
}) {
  const headingId = `${id}-heading`

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        "grid items-start gap-x-12 gap-y-3 py-[clamp(3rem,5vw,5.5rem)] md:grid-cols-[minmax(0,0.86fr)_minmax(0,1fr)]",
        className,
      )}
    >
      <h2
        id={headingId}
        data-scroll-reveal="heading"
        className="text-[clamp(2.75rem,5vw,4.5rem)] leading-none font-bold tracking-[-0.065em] md:pt-3"
      >
        <LandingRevealLine>{title}</LandingRevealLine>
      </h2>
      <SimpleAccordion
        items={items}
        variant="faq"
        defaultOpenId={defaultOpenId}
        className="max-w-[40rem]"
      />
    </section>
  )
}
