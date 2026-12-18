"use client"

// Adapted from shadcn/ui's new-york registry to the Nexus theme.

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { motion } from "motion/react"

import { cn } from "@/lib/utils"
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion"
import { focusRing } from "@/components/layout/styles"

const Tabs = TabsPrimitive.Root
const TabIndicatorContext = React.createContext<{
  value: string
  id: string
  reducedMotion: boolean
} | null>(null)

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & {
    variant?: "underline"
    indicatorValue?: string
  }
>(({ className, variant, indicatorValue, ...props }, ref) => {
  const id = React.useId()
  const reducedMotion = usePrefersReducedMotion()

  return (
    <TabIndicatorContext.Provider
      value={
        variant === "underline" && indicatorValue !== undefined
          ? { value: indicatorValue, id, reducedMotion }
          : null
      }
    >
      <TabsPrimitive.List
        ref={ref}
        className={cn(
          variant === "underline"
            ? "flex h-auto w-full flex-none items-center justify-start gap-5 overflow-x-auto border-b border-[color:var(--portal-border,#eceef1)] px-6 max-[560px]:flex-wrap max-[560px]:gap-x-4 max-[560px]:gap-y-0 max-[560px]:px-3"
            : "inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground",
          className,
        )}
        {...props}
      />
    </TabIndicatorContext.Provider>
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> & {
    variant?: "underline"
  }
>(({ className, variant, children, ...props }, ref) => {
  const indicator = React.useContext(TabIndicatorContext)
  const slidingUnderline =
    variant === "underline" && indicator && !props.asChild

  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        variant === "underline"
          ? `flex min-h-[46px] shrink-0 cursor-pointer items-center whitespace-nowrap border-b-2 border-transparent text-xs font-medium text-[color:var(--portal-muted-foreground,#738096)] hover:text-foreground disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground ${focusRing}`
          : "inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow",
        variant === "underline" &&
          (slidingUnderline
            ? "relative border-b-0"
            : "data-[state=active]:border-b-[color:var(--portal-selected-text,#0b0b0c)]"),
        className,
      )}
      {...props}
    >
      {slidingUnderline && indicator.value === props.value ? (
        <>
          {children}
          <motion.span
            aria-hidden="true"
            data-tab-indicator
            layoutId={indicator.reducedMotion ? undefined : indicator.id}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-[color:var(--portal-selected-text,#0b0b0c)]"
          />
        </>
      ) : (
        children
      )}
    </TabsPrimitive.Trigger>
  )
})
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content> & {
    variant?: "inbox"
  }
>(({ className, variant, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      variant !== "inbox" && "mt-2",
      "ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className,
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
