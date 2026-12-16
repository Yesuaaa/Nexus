"use client"

import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type AriaRole,
  type ReactNode,
} from "react"
import { motion, useReducedMotion } from "motion/react"
import { DataTableEmptyState } from "./responsive-data-table"
import {
  isTablePageChange,
  TABLE_EASE_OUT,
  TABLE_FEEDBACK_MS,
  TABLE_LAYOUT_MS,
  type TableRecordChange,
} from "./table-motion"

export type AccountRowMotionPhase = "steady" | "enter" | "exit"

export type AnimatedRowItem<T> = {
  item: T
  index: number
  phase: AccountRowMotionPhase
  runId?: number
  quick?: boolean
  delayMs?: number
  durationMs?: number
}

export type AnimatedRowSlot<T> = {
  index: number
  exiting: AnimatedRowItem<T> | null
  entering: AnimatedRowItem<T> | null
}

/**
 * Row swap timing: a short in-place crossfade (opacity only, no movement, no
 * stagger). The outgoing row fades out on top while the incoming row fades
 * in beneath it, so the whole table updates as one quiet change.
 */
// Standard "accelerate" / "decelerate" curves.
const EASE_OUT_EXIT = [0.4, 0, 1, 1] as const
const EASE_IN_ENTER = [0, 0, 0.2, 1] as const

export function accountRowMotion({
  phase,
  reduceMotion,
  delayMs = 0,
  durationMs = TABLE_FEEDBACK_MS,
}: {
  phase: AccountRowMotionPhase
  reduceMotion: boolean
  /** Kept for API compatibility; quick and normal swaps now share timing. */
  quick?: boolean
  delayMs?: number
  durationMs?: number
}) {
  const delay = reduceMotion ? 0 : delayMs / 1000
  const initial = phase === "enter" && !reduceMotion ? { opacity: 0 } : false
  const animate =
    phase === "exit"
      ? {
          opacity: 0,
          transition: {
            delay,
            duration: (reduceMotion ? 0 : durationMs) / 1000,
            ease: EASE_OUT_EXIT,
          },
        }
      : phase === "enter"
        ? {
            opacity: 1,
            transition: {
              delay,
              duration: (reduceMotion ? 0 : durationMs) / 1000,
              ease: EASE_IN_ENTER,
            },
          }
        : { opacity: 1, transition: { duration: 0 } }

  return { initial, animate }
}

export function settledAnimatedRows<T>(items: T[]): AnimatedRowSlot<T>[] {
  return items.map((item, index) => ({
    index,
    exiting: null,
    entering: { item, index, phase: "steady" },
  }))
}

export function swapAnimatedRows<T>({
  currentSlots,
  items,
  getKey,
  reduceMotion,
  runId,
  quick,
  pagination,
}: {
  currentSlots: AnimatedRowSlot<T>[]
  items: T[]
  getKey: (item: T) => string
  reduceMotion: boolean
  runId: number
  quick: boolean
  pagination: boolean
}) {
  const currentRows = currentSlots.flatMap((slot) =>
    slot.entering ? [slot.entering] : [],
  )
  const slotCount = Math.max(currentRows.length, items.length)
  const oldKeys = new Set(currentRows.map(({ item }) => getKey(item)))
  const nextKeys = new Set(items.map(getKey))
  const related = !pagination
  const durationMs = related ? TABLE_LAYOUT_MS : TABLE_FEEDBACK_MS
  let animationDuration = 0

  const slots = Array.from(
    { length: slotCount },
    (_, index): AnimatedRowSlot<T> => {
      const current = currentRows[index] ?? null
      const next = items[index] ?? null
      const sameSlot = current && next && getKey(current.item) === getKey(next)
      const exits =
        current &&
        !sameSlot &&
        (!related || !nextKeys.has(getKey(current.item)))
      const enters =
        next && !sameSlot && (!related || !oldKeys.has(getKey(next)))
      if (!reduceMotion && (exits || enters || !sameSlot))
        animationDuration = durationMs

      return {
        index,
        exiting: exits
          ? {
              ...current,
              index,
              phase: "exit",
              runId,
              quick,
              delayMs: 0,
              durationMs,
            }
          : null,
        entering: next
          ? {
              item: next,
              index,
              phase: enters ? "enter" : "steady",
              quick,
              delayMs: 0,
              durationMs,
            }
          : null,
      }
    },
  )

  return { slots, animationDuration }
}

export const AnimatedSlotRow = forwardRef<
  HTMLDivElement,
  {
    children: ReactNode
    className?: string
    delayMs: number
    phase: AccountRowMotionPhase
    reduceMotion: boolean
    quick: boolean
    role?: AriaRole
    onExitComplete?: () => void
    durationMs?: number
    inserted?: boolean
    standaloneExit?: boolean
  }
>(function AnimatedSlotRow(
  {
    children,
    className,
    delayMs,
    phase,
    reduceMotion,
    quick,
    onExitComplete,
    durationMs,
    inserted,
    standaloneExit,
    role = "row",
  },
  ref,
) {
  const values = accountRowMotion({
    phase,
    reduceMotion,
    quick,
    delayMs,
    durationMs,
  })

  return (
    <motion.div
      ref={ref}
      role={role}
      className={className}
      data-animated-slot-row
      data-slot-grid-row
      data-table-inserted={inserted || undefined}
      initial={values.initial}
      animate={values.animate}
      onAnimationComplete={phase === "exit" ? onExitComplete : undefined}
      aria-hidden={phase === "exit"}
      inert={phase === "exit"}
      style={
        phase === "exit" && !standaloneExit
          ? {
              position: "absolute",
              inset: 0,
              zIndex: 1,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
            }
          : {
              position: "relative",
              zIndex: 0,
              width: "100%",
            }
      }
    >
      {children}
    </motion.div>
  )
})

type AnimatedSlotGridBodyProps<T> = {
  items: T[]
  viewKey: string
  quickKey?: string
  animateRows: boolean
  getKey: (item: T) => string
  rowClassName: (item: T, index: number, isLast: boolean) => string
  renderRow: (item: T) => ReactNode
  emptyContent: ReactNode
  emptyHeight?: number
  defaultRowHeight?: number
  /** Use natural row heights for responsive rows when animation is disabled. */
  autoRowHeight?: boolean
  className?: string
  ariaBusy?: boolean
  bodyRole?: AriaRole
  rowRole?: AriaRole
  onRowsSettled?: () => void
  recordChange?: TableRecordChange
}

export function AnimatedSlotGridBody<T>({
  items,
  viewKey,
  quickKey = "",
  animateRows,
  getKey,
  rowClassName,
  renderRow,
  emptyContent,
  emptyHeight = 170,
  defaultRowHeight = 58,
  autoRowHeight = !animateRows,
  className,
  ariaBusy = false,
  onRowsSettled,
  recordChange,
  bodyRole = "rowgroup",
  rowRole = "row",
}: AnimatedSlotGridBodyProps<T>) {
  const useAutoHeight = autoRowHeight
  const reduceMotion = useReducedMotion() ?? false
  const [rowSlots, setRowSlots] = useState<AnimatedRowSlot<T>[]>(() =>
    settledAnimatedRows(items),
  )
  const rowSlotsRef = useRef(rowSlots)
  const latestItemsRef = useRef(items)
  const [rowHeight, setRowHeight] = useState(defaultRowHeight)
  const [isAnimating, setIsAnimating] = useState(false)
  const [animateBodyHeight, setAnimateBodyHeight] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const animationTimerRef = useRef<number | null>(null)
  const bodyHeightTimerRef = useRef<number | null>(null)
  const animationGenerationRef = useRef(0)
  const lastViewKeyRef = useRef<string | null>(null)
  const lastQuickKeyRef = useRef<string | null>(null)
  const handledChange = useRef<TableRecordChange | undefined>(undefined)
  const [inserted, setInserted] = useState<TableRecordChange>()
  const onRowsSettledRef = useRef(onRowsSettled)
  useEffect(() => {
    onRowsSettledRef.current = onRowsSettled
  }, [onRowsSettled])

  const removeExitedRow = useCallback(
    (row: AnimatedRowItem<T>) => {
      setRowSlots((currentSlots) => {
        return currentSlots.map((slot) =>
          slot.exiting &&
          slot.exiting.runId === row.runId &&
          getKey(slot.exiting.item) === getKey(row.item)
            ? { ...slot, exiting: null }
            : slot,
        )
      })
    },
    [getKey],
  )

  useEffect(
    () => () => {
      if (animationTimerRef.current !== null) {
        window.clearTimeout(animationTimerRef.current)
      }
      if (bodyHeightTimerRef.current !== null) {
        window.clearTimeout(bodyHeightTimerRef.current)
      }
    },
    [],
  )

  useLayoutEffect(() => {
    if (useAutoHeight) return
    const firstRow = bodyRef.current?.querySelector<HTMLElement>(
      "[data-slot-grid-row]",
    )
    if (!firstRow) return

    const updateHeight = () => {
      const nextHeight = Math.round(firstRow.getBoundingClientRect().height)
      if (nextHeight > 0) setRowHeight(nextHeight)
    }
    updateHeight()

    const observer = new ResizeObserver(updateHeight)
    observer.observe(firstRow)
    return () => observer.disconnect()
  }, [animateRows, items, rowSlots, useAutoHeight])

  useLayoutEffect(() => {
    if (!animateRows) onRowsSettled?.()
  }, [animateRows, ariaBusy, items, onRowsSettled, quickKey, viewKey])

  useEffect(() => {
    latestItemsRef.current = items
    if (!animateRows) return

    const settle = () => {
      animationGenerationRef.current += 1
      const nextSlots = settledAnimatedRows(latestItemsRef.current)
      rowSlotsRef.current = nextSlots
      setRowSlots(nextSlots)
      setIsAnimating(false)
      onRowsSettledRef.current?.()
    }
    const previousViewKey = lastViewKeyRef.current
    const previousQuickKey = lastQuickKeyRef.current
    const shouldAnimate =
      animateRows &&
      viewKey !== "" &&
      previousViewKey !== null &&
      previousViewKey !== viewKey
    const quick =
      shouldAnimate &&
      previousQuickKey !== null &&
      previousQuickKey !== quickKey

    if (viewKey !== "") {
      lastViewKeyRef.current = viewKey
      lastQuickKeyRef.current = quickKey
    }

    if (
      animationTimerRef.current !== null &&
      rowSlotsRef.current.filter((slot) => slot.entering).length ===
        items.length &&
      items.every((item, index) => {
        const row = rowSlotsRef.current[index]?.entering
        return row && getKey(row.item) === getKey(item)
      })
    ) {
      return
    }

    if (animationTimerRef.current !== null) {
      window.clearTimeout(animationTimerRef.current)
      animationTimerRef.current = null
    }
    if (bodyHeightTimerRef.current !== null) {
      window.clearTimeout(bodyHeightTimerRef.current)
      bodyHeightTimerRef.current = null
    }

    const pendingChange =
      recordChange !== handledChange.current ? recordChange : undefined
    const mutation =
      pendingChange &&
      !ariaBusy &&
      (pendingChange.kind === "insert"
        ? items.some((item) => getKey(item) === pendingChange.id)
        : pendingChange.kind === "remove" &&
          !items.some((item) => getKey(item) === pendingChange.id))
        ? pendingChange
        : undefined
    if (mutation) {
      handledChange.current = mutation
      if (mutation.kind === "insert" && !reduceMotion) setInserted(mutation)
    }

    if (reduceMotion || (!shouldAnimate && !mutation)) {
      settle()
      setAnimateBodyHeight(false)
      return
    }

    const runId = animationGenerationRef.current + 1
    const { slots, animationDuration } = swapAnimatedRows({
      currentSlots: rowSlotsRef.current,
      items,
      getKey,
      reduceMotion,
      runId,
      quick,
      pagination:
        !mutation &&
        previousViewKey !== null &&
        isTablePageChange(previousViewKey, viewKey),
    })
    if (animationDuration === 0) {
      settle()
      setAnimateBodyHeight(false)
      return
    }

    animationGenerationRef.current = runId
    rowSlotsRef.current = slots
    setRowSlots(slots)
    setIsAnimating(true)
    setAnimateBodyHeight(true)
    animationTimerRef.current = window.setTimeout(() => {
      const finalSlots = settledAnimatedRows(latestItemsRef.current)
      rowSlotsRef.current = finalSlots
      setRowSlots(finalSlots)
      setIsAnimating(false)
      animationTimerRef.current = null
      onRowsSettledRef.current?.()
      bodyHeightTimerRef.current = window.setTimeout(() => {
        setAnimateBodyHeight(false)
        bodyHeightTimerRef.current = null
      }, 250)
    }, animationDuration)
  }, [
    animateRows,
    ariaBusy,
    getKey,
    items,
    quickKey,
    recordChange,
    reduceMotion,
    viewKey,
  ])

  const visibleRowCount = animateRows
    ? rowSlots.filter(({ entering }) => entering).length
    : items.length
  const bodyHeight =
    visibleRowCount > 0 ? visibleRowCount * rowHeight : emptyHeight

  return (
    <div
      ref={bodyRef}
      role={bodyRole}
      aria-live="polite"
      aria-busy={ariaBusy || (animateRows && isAnimating)}
      className={className}
      style={{
        height:
          useAutoHeight && (animateRows ? rowSlots.length : visibleRowCount) > 0
            ? undefined
            : bodyHeight,
        transition:
          animateRows && animateBodyHeight
            ? "height " +
              (reduceMotion ? 0 : TABLE_LAYOUT_MS) +
              "ms cubic-bezier(0, 0, 0.2, 1)"
            : "none",
      }}
    >
      {visibleRowCount === 0 && (!animateRows || !isAnimating) && (
        <div role="row" className="h-full">
          <div role="cell" className="h-full">
            <DataTableEmptyState className="h-full min-h-0" announce={false}>
              {ariaBusy ? "Searching…" : emptyContent}
            </DataTableEmptyState>
          </div>
        </div>
      )}
      {animateRows
        ? rowSlots.map((slot) => {
            const renderSlotRow = (
              row: AnimatedRowItem<T>,
              delayMs: number,
              phase: "entering" | "exiting",
            ) => (
              <AnimatedSlotRow
                key={`${getKey(row.item)}:${phase}`}
                role={rowRole}
                className={rowClassName(
                  row.item,
                  slot.index,
                  slot.index === rowSlots.length - 1,
                )}
                delayMs={delayMs}
                durationMs={row.durationMs}
                inserted={
                  inserted?.id === getKey(row.item) && phase === "entering"
                }
                standaloneExit={!slot.entering && useAutoHeight}
                phase={row.phase}
                reduceMotion={reduceMotion}
                quick={row.quick ?? false}
                onExitComplete={
                  phase === "exiting" ? () => removeExitedRow(row) : undefined
                }
              >
                {renderRow(row.item)}
              </AnimatedSlotRow>
            )

            return (
              <motion.div
                key={
                  slot.entering
                    ? getKey(slot.entering.item)
                    : slot.exiting?.durationMs === TABLE_LAYOUT_MS
                      ? getKey(slot.exiting.item)
                      : `exit:${slot.index}`
                }
                layout={reduceMotion ? false : "position"}
                layoutDependency={isAnimating ? rowSlots : viewKey}
                transition={{
                  height: {
                    duration: TABLE_LAYOUT_MS / 1000,
                    ease: TABLE_EASE_OUT,
                  },
                  layout: {
                    duration: TABLE_LAYOUT_MS / 1000,
                    ease: TABLE_EASE_OUT,
                  },
                }}
                className="relative"
                initial={false}
                animate={
                  slot.entering && useAutoHeight
                    ? undefined
                    : { height: slot.entering ? rowHeight : 0 }
                }
                style={{
                  height: useAutoHeight ? undefined : rowHeight,
                  overflow: !slot.entering ? "hidden" : undefined,
                }}
              >
                {slot.exiting &&
                  renderSlotRow(
                    slot.exiting,
                    slot.exiting.delayMs ?? 0,
                    "exiting",
                  )}
                {slot.entering &&
                  renderSlotRow(
                    slot.entering,
                    slot.entering.delayMs ?? 0,
                    "entering",
                  )}
              </motion.div>
            )
          })
        : items.map((item, index) => (
            <div
              key={getKey(item)}
              className="relative"
              style={useAutoHeight ? undefined : { height: rowHeight }}
            >
              <div
                data-slot-grid-row
                role={rowRole}
                className={rowClassName(
                  item,
                  index,
                  index === items.length - 1,
                )}
              >
                {renderRow(item)}
              </div>
            </div>
          ))}
    </div>
  )
}
