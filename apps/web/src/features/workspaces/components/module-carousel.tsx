"use client"

import { useRef, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { WorkspaceModule } from "../../dashboard/model/workspace-modules"
import { ModuleCard } from "./module-card"

const visibleModules = 5
const centerOffset = Math.floor(visibleModules / 2)

export function ModuleCarousel({ modules }: { modules: WorkspaceModule[] }) {
  const [selectedIndex, setSelectedIndex] = useState(
    Math.floor((modules.length - 1) / 2),
  )
  const touchStart = useRef<number | null>(null)
  const swiped = useRef(false)
  const moduleCount = modules.length
  const activeIndex = Math.min(selectedIndex, moduleCount - 1)
  const lastStart = Math.max(0, moduleCount - visibleModules)
  const clampStart = (start: number) => Math.max(0, Math.min(start, lastStart))
  const firstVisible = clampStart(activeIndex - centerOffset)

  function move(direction: number) {
    setSelectedIndex((current) => {
      const start = clampStart(current - centerOffset)
      const nextStart = clampStart(start + direction)
      return nextStart === start ? current : nextStart + centerOffset
    })
  }

  return (
    <section
      aria-label="Available workspaces"
      aria-roledescription="carousel"
      className="relative mx-auto min-h-[400px] w-full max-w-[1616px] flex-1 overflow-clip"
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault()
          move(event.key === "ArrowLeft" ? -1 : 1)
        }
      }}
      onTouchStart={(event) => {
        touchStart.current = event.touches[0]?.clientX ?? null
        swiped.current = false
      }}
      onTouchEnd={(event) => {
        const end = event.changedTouches[0]?.clientX
        if (touchStart.current !== null && end !== undefined) {
          const distance = touchStart.current - end
          if (Math.abs(distance) > 40) {
            swiped.current = true
            move(distance > 0 ? 1 : -1)
          }
        }
        touchStart.current = null
      }}
      onClickCapture={(event) => {
        if (swiped.current) {
          event.preventDefault()
          event.stopPropagation()
          swiped.current = false
        }
      }}
    >
      {/* Clipping must not create a scroll container: focusing a distant card
          would otherwise scroll the track independently of activeIndex. */}
      <div className="absolute inset-y-0 inset-x-14 mx-auto max-w-[1480px] overflow-clip [container-type:inline-size] [--module-card-width:calc((100cqw_-_80px)/5)]">
        {modules.map((module, position) => {
          const slot = position - firstVisible

          return (
            <div
              key={module.id}
              className="absolute top-1/2 w-(--module-card-width) -translate-y-1/2 transition-[left] duration-500 ease-out motion-reduce:transition-none"
              style={{
                left: `calc(${slot} * (var(--module-card-width) + 20px))`,
              }}
              onFocusCapture={(event) => {
                // Keep pointer targets stationary between pointer-down and click.
                if (
                  event.target instanceof HTMLElement &&
                  event.target.matches(":focus-visible")
                )
                  setSelectedIndex(position)
              }}
            >
              <ModuleCard module={module} active={position === activeIndex} />
            </div>
          )
        })}
      </div>
      {[
        { direction: -1, label: "Previous module", Icon: ChevronLeft },
        { direction: 1, label: "Next module", Icon: ChevronRight },
      ].map(({ direction, label, Icon }) => (
        <Button
          key={label}
          type="button"
          variant="brandOutline"
          size="sm"
          aria-label={label}
          data-no-tooltip
          disabled={
            direction < 0 ? firstVisible === 0 : firstVisible === lastStart
          }
          onClick={() => move(direction)}
          className="absolute z-30 size-11 -translate-y-1/2 rounded-full !border-0 p-0 text-[var(--portal-selected-text,#294c96)] hover:!border-0 disabled:opacity-0"
          style={{
            // Exclude half of the title's 16px gap + 65px height.
            top: "calc(50% - 40.5px)",
            [direction < 0 ? "left" : "right"]: 0,
          }}
        >
          <Icon className="size-5" />
        </Button>
      ))}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        Modules {firstVisible + 1}–
        {Math.min(firstVisible + visibleModules, moduleCount)} of {moduleCount}
      </span>
    </section>
  )
}
