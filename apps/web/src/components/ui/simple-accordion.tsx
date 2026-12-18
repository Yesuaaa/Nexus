import { useId, type ComponentProps, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"
import "./simple-accordion.css"

type SimpleAccordionItem = {
  id: string
  title: string
  description: ReactNode
}

export function SimpleAccordion({
  items,
  className,
  titleClassName,
  answerClassName,
  variant = "default",
  defaultOpenId,
}: {
  items: readonly SimpleAccordionItem[]
  className?: string
  titleClassName?: string
  answerClassName?: string
  variant?: "default" | "faq"
  defaultOpenId?: string
}) {
  const groupName = useId()
  const isFaq = variant === "faq"

  return (
    <div className={className}>
      {items.map(({ id, title, description }) => (
        <details
          key={id}
          name={groupName}
          open={id === defaultOpenId || undefined}
          className={cn(
            "group border-b border-(--landing-line)",
            isFaq && "simple-accordion-faq",
          )}
        >
          <summary
            className={cn(
              "flex w-full cursor-pointer list-none items-center justify-between gap-5 text-left text-(color:--landing-ink)",
              "focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-(--landing-blue) [&::-webkit-details-marker]:hidden",
              isFaq
                ? "min-h-[clamp(4.25rem,6.2vw,5.5rem)] py-4 text-[clamp(1.125rem,1.85vw,1.625rem)] leading-tight font-semibold tracking-tight group-open:text-(color:--landing-action)"
                : "min-h-14 py-4 text-[15px] leading-[1.4] font-semibold max-[851px]:text-sm max-[761px]:text-[15px]",
            )}
          >
            <span className={titleClassName}>{title}</span>
            {isFaq ? (
              <span
                aria-hidden="true"
                className="relative grid size-4 shrink-0 place-items-center"
              >
                <span className="col-start-1 row-start-1 h-px w-full bg-current" />
                <span className="col-start-1 row-start-1 h-full w-px bg-current transition-transform duration-300 ease-in-out group-open:rotate-90 motion-reduce:transition-none" />
              </span>
            ) : (
              <ChevronDown
                size={20}
                aria-hidden="true"
                className="shrink-0 text-(color:--landing-muted) transition-[color,transform] duration-200 ease-out group-open:rotate-180 group-open:text-(color:--landing-blue) motion-reduce:transition-none"
              />
            )}
          </summary>
          {isFaq ? (
            <div className="simple-accordion-answer">
              <div
                className={cn(
                  "max-w-[29rem] pr-4 pb-6 text-sm leading-relaxed text-(color:--landing-muted)",
                  answerClassName,
                )}
              >
                {description}
              </div>
            </div>
          ) : (
            <p
              className={cn(
                "pr-[38px] pb-[18px] text-[15px] leading-normal text-(color:--landing-muted)",
                answerClassName,
              )}
            >
              {description}
            </p>
          )}
        </details>
      ))}
    </div>
  )
}

/** Independent disclosure for forms. Keeps its content mounted when closed. */
export function AccordionSection({
  title,
  children,
  className,
  ...props
}: Omit<ComponentProps<"details">, "title"> & {
  title: ReactNode
}) {
  return (
    <details
      className={cn(
        "group min-w-0 rounded-lg border border-border px-3",
        className,
      )}
      {...props}
    >
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="grid min-w-0 gap-3 border-t border-border py-3">
        {children}
      </div>
    </details>
  )
}
