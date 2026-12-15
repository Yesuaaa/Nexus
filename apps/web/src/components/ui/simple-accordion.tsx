import { useId, type ComponentProps, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

type SimpleAccordionItem = {
  id: string
  title: string
  description: string
}

export function SimpleAccordion({
  items,
  className,
  titleClassName,
}: {
  items: readonly SimpleAccordionItem[]
  className?: string
  titleClassName?: string
}) {
  const groupName = useId()

  return (
    <div className={className}>
      {items.map(({ id, title, description }) => (
        <details
          key={id}
          name={groupName}
          className="group border-b border-(--landing-line)"
        >
          <summary
            className={cn(
              "flex min-h-14 w-full cursor-pointer list-none items-center justify-between gap-5 py-4 text-left text-[15px] leading-[1.4] font-semibold text-(color:--landing-ink)",
              "focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-(--landing-blue) [&::-webkit-details-marker]:hidden",
              "max-[851px]:text-sm max-[761px]:text-[15px]",
            )}
          >
            <span className={titleClassName}>{title}</span>
            <ChevronDown
              size={20}
              aria-hidden="true"
              className="shrink-0 text-(color:--landing-muted) transition-[color,transform] duration-200 ease-out group-open:rotate-180 group-open:text-(color:--landing-blue) motion-reduce:transition-none"
            />
          </summary>
          <p className="pr-[38px] pb-[18px] text-[15px] leading-normal text-(color:--landing-muted)">
            {description}
          </p>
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
