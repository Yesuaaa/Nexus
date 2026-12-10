"use client"

// Adapted from shadcn/ui's new-york registry to the Nexus theme.

import * as React from "react"
import * as SelectPrimitive from "@radix-ui/react-select"
import { ChevronDown, ChevronUp } from "lucide-react"

import { CheckIcon } from "@/components/ui/check-icon"
import { styleNonce } from "@/lib/style-nonce"
import { cn } from "@/lib/utils"
import { MenuMotion } from "./menu-motion"
import { OptionLabelSize, optionLabelGrid } from "./option-label-size"

const SelectSizing = React.createContext("")

function optionText(children: React.ReactNode): string {
  return React.Children.toArray(children)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") return child
      if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
        return optionText(child.props.children)
      }
      return ""
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
}

function selectLabels(children: React.ReactNode): string {
  return React.Children.toArray(children)
    .map((child) => {
      if (
        !React.isValidElement<{
          children?: React.ReactNode
          placeholder?: React.ReactNode
          textValue?: string
        }>(child)
      )
        return ""

      if (child.type === SelectItem) {
        return child.props.textValue || optionText(child.props.children)
      }
      if (child.type === SelectValue) return optionText(child.props.placeholder)
      return selectLabels(child.props.children)
    })
    .filter(Boolean)
    .join("\n")
}

function Select({
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return (
    <SelectSizing.Provider value={selectLabels(children)}>
      <SelectPrimitive.Root {...props}>{children}</SelectPrimitive.Root>
    </SelectSizing.Provider>
  )
}

const SelectGroup = SelectPrimitive.Group

const SelectValue = SelectPrimitive.Value

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & {
    size?: "default" | "compact"
  }
>(({ className, children, size = "default", ...props }, ref) => {
  const labels = React.useContext(SelectSizing)
  return (
    <SelectPrimitive.Trigger
      ref={ref}
      className={cn(
        "flex min-w-0 items-center justify-between gap-2 whitespace-nowrap rounded-md border border-input bg-transparent shadow-sm [body[data-internal-controls=true]_&]:shadow-none ring-offset-background data-[placeholder]:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:min-w-0 [&>span]:line-clamp-1",
        size === "compact"
          ? "min-h-8 w-auto gap-2 px-2 py-1 text-xs"
          : "h-9 w-full px-3 py-2 text-sm",
        labels && optionLabelGrid,
        className,
      )}
      {...props}
    >
      {children}
      {labels && <OptionLabelSize labels={labels} />}
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
})
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName

const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn(
      "flex cursor-default items-center justify-center py-1",
      className,
    )}
    {...props}
  >
    <ChevronUp className="h-4 w-4" />
  </SelectPrimitive.ScrollUpButton>
))
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName

const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn(
      "flex cursor-default items-center justify-center py-1",
      className,
    )}
    {...props}
  >
    <ChevronDown className="h-4 w-4" />
  </SelectPrimitive.ScrollDownButton>
))
SelectScrollDownButton.displayName =
  SelectPrimitive.ScrollDownButton.displayName

type SelectContentProps = React.ComponentPropsWithoutRef<
  typeof SelectPrimitive.Content
> & {
  maxHeight?: "default" | "roomy"
  fitOptions?: boolean
}

const selectContentHeightClass = {
  default: "max-h-[min(20rem,var(--radix-select-content-available-height))]",
  roomy: "max-h-[min(32rem,var(--radix-select-content-available-height))]",
} as const

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  SelectContentProps
>(
  (
    {
      className,
      children,
      position = "popper",
      maxHeight = "default",
      fitOptions = false,
      ...props
    },
    ref,
  ) => (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        ref={ref}
        className={cn(
          "relative z-[130] flex min-w-0 max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-lg border border-[color:var(--portal-border,#e1e4ea)] bg-[var(--portal-elevated,var(--background))] text-foreground shadow-md origin-[var(--radix-select-content-transform-origin)]",
          selectContentHeightClass[maxHeight],
          position === "popper" &&
            "w-[var(--radix-select-trigger-width)] max-w-[min(calc(100vw-16px),var(--radix-select-content-available-width))]",
          fitOptions && "whitespace-normal",
          className,
        )}
        position={position}
        sideOffset={4}
        collisionPadding={8}
        hideWhenDetached
        {...props}
        asChild
      >
        <MenuMotion>
          <SelectScrollUpButton />
          <SelectPrimitive.Viewport
            nonce={styleNonce()}
            className={cn("p-1", position === "popper" && "w-full min-w-0")}
          >
            {children}
          </SelectPrimitive.Viewport>
          <SelectScrollDownButton />
        </MenuMotion>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  ),
)
SelectContent.displayName = SelectPrimitive.Content.displayName

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn("px-2 py-1.5 text-sm font-semibold", className)}
    {...props}
  />
))
SelectLabel.displayName = SelectPrimitive.Label.displayName

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item> & {
    wrapLabel?: boolean
  }
>(({ className, children, wrapLabel, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex min-h-8 w-full min-w-0 cursor-pointer select-none items-center rounded-md py-1.5 pl-2 pr-8 text-xs outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      wrapLabel
        ? "[&>span:last-child]:min-w-0 [&>span:last-child]:whitespace-normal [&>span:last-child]:[overflow-wrap:anywhere]"
        : "[&>span:last-child]:truncate",
      className,
    )}
    {...props}
  >
    <span className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <CheckIcon />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
))
SelectItem.displayName = SelectPrimitive.Item.displayName

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-muted", className)}
    {...props}
  />
))
SelectSeparator.displayName = SelectPrimitive.Separator.displayName

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
}
