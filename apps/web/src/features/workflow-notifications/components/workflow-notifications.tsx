"use client"
import {
  useDatePreferences,
  usePreferences,
} from "@/features/settings/providers/preferences-provider"

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react"
import { Bell, CheckCheck, ChevronDown } from "lucide-react"
import { sileo } from "@/lib/toast"
import { apiRequest } from "@/features/auth/api/auth-api"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  accountDropdownWidth,
  dropdownMenuClass,
  topbarDropdownMaxWidthClass,
  topbarDropdownViewportPadding,
} from "@/components/ui/dropdown-styles"
import { iconButtonClass } from "@/components/layout/styles"
import { WorkflowNotificationItem } from "./workflow-notification-item"
import {
  useWorkflowInbox,
  type WorkflowNotification,
} from "./workflow-notification-provider"

const filters = ["all", "unread"] as const

export function WorkflowNotifications({
  alignTo,
}: {
  alignTo: RefObject<HTMLDivElement | null>
}) {
  const { timeZone, formatDate, formatDateTime, formatTime } =
    useDatePreferences()
  const { preferences } = usePreferences()
  const {
    result,
    error,
    unreadCount,
    filter,
    setFilter,
    load,
    loadPrevious,
    loadingPrevious,
    resetHistory,
  } = useWorkflowInbox()
  const groupId = useId()
  const [markingRead, setMarkingRead] = useState(false)
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [placement, setPlacement] = useState<{
    offset: number
    maxWidth: number
  } | null>(null)
  const updateAlignment = useCallback((controls: HTMLDivElement) => {
    const trigger = triggerRef.current
    if (!trigger) return
    const viewportStart = topbarDropdownViewportPadding
    const viewportEnd = document.documentElement.clientWidth - viewportStart
    const accountMenuWidth = Math.min(
      accountDropdownWidth,
      viewportEnd - viewportStart,
    )
    const accountMenuEnd = Math.max(
      viewportStart + accountMenuWidth,
      Math.min(controls.getBoundingClientRect().right, viewportEnd),
    )
    setPlacement({
      offset: trigger.getBoundingClientRect().right - accountMenuEnd,
      maxWidth: accountMenuEnd - viewportStart,
    })
  }, [])

  useEffect(() => {
    const controls = alignTo.current
    if (!open || !controls) return
    const update = () => updateAlignment(controls)
    const observer = new ResizeObserver(update)
    observer.observe(controls)
    window.addEventListener("resize", update)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", update)
    }
  }, [alignTo, open, updateAlignment])

  async function read(id: string) {
    try {
      await apiRequest(
        `/api/request-workflows/notifications/${encodeURIComponent(id)}/read`,
        { method: "PATCH" },
      )
      await load()
    } catch {
      /* The unread marker remains so a later visit can retry. */
    }
  }
  async function readAll() {
    if (markingRead || !unreadCount) return
    setMarkingRead(true)
    try {
      await apiRequest("/api/request-workflows/notifications/read-all", {
        method: "PATCH",
      })
      await load()
      sileo.success({ title: "All notifications marked as read" })
    } catch {
      sileo.error({
        title: "Couldn't mark all notifications as read. Try again.",
      })
    } finally {
      setMarkingRead(false)
    }
  }

  const groups = new Map<string, WorkflowNotification[]>()
  for (const item of result?.notifications ?? []) {
    const day = formatDate(item.createdAt)
    const group = groups.get(day)
    if (group) group.push(item)
    else groups.set(day, [item])
  }
  const dayFormat = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  })

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(open) => {
        setOpen(open)
        if (open) {
          if (alignTo.current) updateAlignment(alignTo.current)
          void load()
        } else resetHistory()
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
          className={`${iconButtonClass} relative text-[color:var(--portal-foreground,#1b1b1b)] data-[state=open]:bg-[var(--portal-hover,#e9eef5)] data-[state=open]:outline-none`}
        >
          <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-0 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--portal-brand,#203f8c)] px-1 text-[9px] font-medium text-white"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        data-notification-menu
        align="end"
        alignOffset={placement?.offset ?? 0}
        sideOffset={8}
        collisionPadding={topbarDropdownViewportPadding}
        style={{ maxWidth: placement?.maxWidth }}
        className={`${dropdownMenuClass} ${topbarDropdownMaxWidthClass} flex max-h-[min(620px,var(--radix-dropdown-menu-content-available-height,82dvh))] w-96 flex-col overflow-hidden p-0`}
      >
        <div className="shrink-0 border-b border-border px-3 pt-2.5 pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5">
            <div className="flex items-center gap-1.5">
              <p className="m-0 text-base leading-6 font-semibold">
                Notifications
              </p>
              {unreadCount > 0 && (
                <span className="rounded-full bg-muted px-2 text-[11px] leading-4 font-semibold whitespace-nowrap text-[color:var(--portal-selected-text,#203f8c)]">
                  {unreadCount} new
                </span>
              )}
            </div>
            <DropdownMenuItem
              disabled={markingRead || !unreadCount}
              onSelect={(event) => {
                event.preventDefault()
                void readAll()
              }}
              className="min-h-8 cursor-pointer gap-1 rounded-md px-1 text-[11px] font-semibold text-[color:var(--portal-selected-text,#203f8c)] focus:bg-muted focus:text-[color:var(--portal-selected-text,#203f8c)] [&>svg]:size-3.5"
            >
              <CheckCheck aria-hidden="true" />
              {markingRead ? "Marking as read…" : "Mark all as read"}
            </DropdownMenuItem>
          </div>
          <DropdownMenuGroup
            aria-label="Filter notifications"
            className="mt-2.5 flex items-center gap-1"
          >
            {filters.map((value) => (
              <DropdownMenuItem
                key={value}
                role="menuitemradio"
                aria-checked={filter === value}
                onSelect={(event) => {
                  event.preventDefault()
                  setFilter(value)
                }}
                className="min-h-[30px] cursor-pointer rounded-lg px-3 text-xs font-semibold text-muted-foreground aria-checked:bg-muted aria-checked:text-foreground focus:bg-muted focus:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                {value === "all" ? "All" : `Unread (${unreadCount})`}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </div>
        <div
          data-notification-scroll
          className="min-h-0 overflow-y-auto overscroll-contain px-1.5 pt-2 pb-2"
        >
          {groups.size ? (
            Array.from(groups, ([day, items], index) => {
              const labelId = `${groupId}-${index}`
              return (
                <DropdownMenuGroup
                  key={day}
                  aria-labelledby={labelId}
                  className="space-y-0.5 pb-1 last:pb-0"
                >
                  <DropdownMenuLabel
                    id={labelId}
                    className="px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground"
                    title={day}
                  >
                    {dayFormat.format(new Date(items[0]!.createdAt))}
                  </DropdownMenuLabel>
                  {items.map((item) => (
                    <WorkflowNotificationItem
                      key={item.id}
                      item={item}
                      time={formatTime(item.createdAt)}
                      timestamp={formatDateTime(item.createdAt)}
                      onRead={read}
                    />
                  ))}
                </DropdownMenuGroup>
              )
            })
          ) : (
            <p
              role="status"
              className="m-0 px-3 py-5 text-xs text-muted-foreground"
            >
              {error
                ? "Couldn't load notifications."
                : !result
                  ? "Loading notifications…"
                  : !preferences.workflowNotifications
                    ? "Notifications are muted. You can turn them on in Settings."
                    : filter === "unread"
                      ? "No unread notifications."
                      : "You're all caught up."}
            </p>
          )}
          {result?.nextCursor && (
            <DropdownMenuItem
              disabled={loadingPrevious}
              onSelect={(event) => {
                event.preventDefault()
                void loadPrevious().then((loaded) => {
                  if (!loaded)
                    sileo.error({
                      title: "Couldn't load previous notifications. Try again.",
                    })
                })
              }}
              className="mt-1 min-h-8 cursor-pointer justify-center gap-1.5 rounded-lg text-xs font-semibold text-[color:var(--portal-selected-text,#203f8c)] focus:bg-muted focus:text-[color:var(--portal-selected-text,#203f8c)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&>svg]:size-3.5"
            >
              <ChevronDown aria-hidden="true" />
              {loadingPrevious ? "Loading previous…" : "See previous"}
            </DropdownMenuItem>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
