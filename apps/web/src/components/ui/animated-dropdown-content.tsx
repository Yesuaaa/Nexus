"use client"

import type { ComponentProps } from "react"
import { AnimatePresence } from "motion/react"
import { DropdownMenuContent } from "@/components/ui/dropdown-menu"
import { MenuMotion } from "./menu-motion"
import { cn } from "@/lib/utils"

export function AnimatedDropdownContent({
  open,
  children,
  className,
  ...props
}: ComponentProps<typeof DropdownMenuContent> & { open: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <DropdownMenuContent
          {...props}
          forceMount
          asChild
          className={cn(className, "data-[state=closed]:pointer-events-none")}
        >
          <MenuMotion>{children}</MenuMotion>
        </DropdownMenuContent>
      )}
    </AnimatePresence>
  )
}
