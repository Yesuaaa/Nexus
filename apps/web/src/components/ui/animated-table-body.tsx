"use client"

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { motion, useReducedMotion } from "motion/react"
import {
  accountRowMotion,
  settledAnimatedRows,
  swapAnimatedRows,
  type AnimatedRowSlot,
} from "./animated-data-row"
import { TableEmptyRow, TableErrorRow } from "./table"
import {
  isTablePageChange,
  TABLE_EASE_OUT,
  TABLE_LAYOUT_MS,
} from "./table-motion"

type RowLayout = {
  top: number
  width: number
  height: number
  columns: number[]
}
const rowKey = (item: { id: string }) => item.id

/** The account-table transition for semantic HTML tables, with frozen exit cells. */
export function AnimatedTableBody<T extends { id: string }>({
  items,
  viewKey,
  quickKey = "",
  animateRows = true,
  renderRow,
  rowClassName,
  emptyContent,
  error,
  onRetry,
  columns,
  onRowsSettled,
  stateClassName,
}: {
  items: T[]
  viewKey: string
  quickKey?: string
  animateRows?: boolean
  renderRow: (item: T) => ReactNode
  rowClassName?: string | ((item: T) => string)
  emptyContent: ReactNode
  error?: ReactNode
  onRetry?: () => void
  columns: number
  onRowsSettled?: () => void
  stateClassName?: string
}) {
  const reduced = useReducedMotion() ?? false
  const [slots, setSlots] = useState(() => settledAnimatedRows(items))
  const slotsRef = useRef<AnimatedRowSlot<T>[]>(slots)
  const bodyRef = useRef<HTMLTableSectionElement>(null)
  const layouts = useRef(new Map<string, RowLayout>())
  const [exitLayouts, setExitLayouts] = useState(new Map<string, RowLayout>())
  const previous = useRef({ view: viewKey, quick: quickKey })
  const callback = useRef(onRowsSettled)
  const [animating, setAnimating] = useState(false)
  const timerRef = useRef<number | null>(null)
  const latestItems = useRef(items)
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )
  useEffect(() => {
    callback.current = onRowsSettled
  }, [onRowsSettled])

  useLayoutEffect(() => {
    if (!animateRows) return
    const body = bodyRef.current
    if (!body) return
    const measure = () => {
      const next = new Map<string, RowLayout>()
      for (const row of body.querySelectorAll<HTMLTableRowElement>(
        "tr[data-row-id]:not([data-exiting])",
      )) {
        const box = row.getBoundingClientRect()
        next.set(row.dataset.rowId!, {
          top: box.top - body.getBoundingClientRect().top,
          width: box.width,
          height: box.height,
          columns: Array.from(
            row.cells,
            (cell) => cell.getBoundingClientRect().width,
          ),
        })
      }
      layouts.current = next
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(body)
    return () => observer.disconnect()
  }, [animateRows, slots])

  useLayoutEffect(() => {
    if (!animateRows) onRowsSettled?.()
  }, [animateRows, items, onRowsSettled, quickKey, viewKey])

  useEffect(() => {
    latestItems.current = items
    if (!animateRows) {
      previous.current = { view: viewKey, quick: quickKey }
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      return
    }

    const pagination = isTablePageChange(previous.current.view, viewKey)
    const changed = Boolean(
      viewKey && previous.current.view && previous.current.view !== viewKey,
    )
    const quick = previous.current.quick !== quickKey
    if (viewKey) previous.current = { view: viewKey, quick: quickKey }
    const settle = () => {
      const next = settledAnimatedRows(latestItems.current)
      timerRef.current = null
      slotsRef.current = next
      setSlots(next)
      setAnimating(false)
      callback.current?.()
    }
    if (
      timerRef.current !== null &&
      slotsRef.current.filter((slot) => slot.entering).length ===
        items.length &&
      items.every(
        (item, index) => slotsRef.current[index]?.entering?.item.id === item.id,
      )
    )
      return
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    if (!changed || reduced) {
      settle()
      return
    }
    const { slots: next, animationDuration } = swapAnimatedRows({
      currentSlots: slotsRef.current,
      items,
      getKey: rowKey,
      reduceMotion: reduced,
      runId: 0,
      quick,
      pagination,
    })
    if (!animationDuration) {
      settle()
      return
    }
    setExitLayouts(new Map(layouts.current))
    slotsRef.current = next
    setSlots(next)
    setAnimating(true)
    timerRef.current = window.setTimeout(settle, animationDuration)
  }, [animateRows, items, viewKey, quickKey, reduced])

  const emptyRow = error ? (
    <TableErrorRow
      message={error}
      onRetry={onRetry}
      colSpan={columns}
      stateClassName={stateClassName}
    />
  ) : (
    <TableEmptyRow
      colSpan={columns}
      className={stateClassName}
      announce={false}
    >
      {emptyContent}
    </TableEmptyRow>
  )

  if (!animateRows) {
    return (
      <tbody className="relative" aria-live="polite" aria-busy={false}>
        {error || items.length === 0
          ? emptyRow
          : items.map((item) => (
              <tr
                key={item.id}
                data-slot-table-row
                className={
                  typeof rowClassName === "function"
                    ? rowClassName(item)
                    : rowClassName
                }
              >
                {renderRow(item)}
              </tr>
            ))}
      </tbody>
    )
  }

  return (
    <motion.tbody
      ref={bodyRef}
      className="relative"
      aria-live="polite"
      aria-busy={animating}
    >
      {slots.length === 0 && emptyRow}
      {slots.flatMap((slot) =>
        [slot.exiting, slot.entering]
          .filter((row) => row !== null)
          .map((row) => {
            const exiting = row.phase === "exit"
            const layout = exitLayouts.get(row.item.id)
            const values = accountRowMotion({
              phase: row.phase,
              reduceMotion: reduced,
              quick: row.quick,
              durationMs: row.durationMs,
              delayMs: row.delayMs,
            })
            return (
              <motion.tr
                key={`${row.item.id}:${exiting ? "exit" : "row"}`}
                data-row-id={row.item.id}
                data-exiting={exiting ? "" : undefined}
                data-animated-slot-row
                className={
                  typeof rowClassName === "function"
                    ? rowClassName(row.item)
                    : rowClassName
                }
                initial={values.initial}
                animate={{
                  ...values.animate,
                  transition: {
                    ...values.animate.transition,
                    layout: {
                      duration: reduced ? 0 : TABLE_LAYOUT_MS / 1000,
                      ease: TABLE_EASE_OUT,
                    },
                  },
                }}
                layout={exiting || reduced ? false : "position"}
                layoutDependency={animating ? slots : viewKey}
                aria-hidden={exiting}
                inert={exiting}
                style={
                  exiting
                    ? {
                        position: "absolute",
                        top: layout?.top ?? 0,
                        left: 0,
                        width: layout?.width ?? "100%",
                        height: layout?.height,
                        display: "grid",
                        gridTemplateColumns: layout?.columns
                          .map((width) => `${width}px`)
                          .join(" "),
                        alignItems: "center",
                        pointerEvents: "none",
                      }
                    : undefined
                }
              >
                {renderRow(row.item)}
              </motion.tr>
            )
          }),
      )}
      {slots
        .filter((slot) => !slot.entering && slot.exiting)
        .map((slot) => (
          <motion.tr
            key={`spacer-${slot.index}`}
            aria-hidden="true"
            inert
            initial={{
              height: exitLayouts.get(slot.exiting!.item.id)?.height ?? 58,
            }}
            animate={{ height: 0 }}
            transition={{
              duration: TABLE_LAYOUT_MS / 1000,
              ease: TABLE_EASE_OUT,
            }}
          >
            <td colSpan={columns} className="p-0" />
          </motion.tr>
        ))}
    </motion.tbody>
  )
}
