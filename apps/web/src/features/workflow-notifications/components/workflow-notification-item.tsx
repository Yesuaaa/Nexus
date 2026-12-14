import Link from "next/link"
import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  CreditCard,
  FolderOpen,
  MessageSquareText,
} from "lucide-react"
import { Avatar } from "@/components/ui/avatar"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { cn } from "@/lib/utils"
import {
  approvalNotificationHref,
  workspaceNotificationHref,
} from "../model/notification-href"
import type { WorkflowNotification } from "./workflow-notification-provider"

function notificationHref({ entityId, requestId, type }: WorkflowNotification) {
  if (type === "PAYROLL_DESTINATION_DECIDED") return "/my-payroll"
  if (entityId && type.startsWith("ATTENDANCE_")) {
    const section = type.startsWith("ATTENDANCE_OVERTIME_")
      ? "overtime"
      : "corrections"
    return `/attendance/requests/${section}?request=${encodeURIComponent(entityId)}`
  }
  if (entityId && type.startsWith("LEAVE_"))
    return `/attendance/requests/leave?request=${encodeURIComponent(entityId)}`
  if (
    entityId &&
    [
      "PROJECT_ACTIVATED",
      "PROJECT_CANCELLATION_REQUESTED",
      "PROJECT_CANCELLATION_APPROVED",
      "PROJECT_CANCELLATION_DECLINED",
      "PROJECT_CHANGE_REQUESTED",
      "PROJECT_DELIVERABLE_CLIENT_APPROVED",
      "PROJECT_DELIVERABLE_REVISION_REQUESTED",
      "STAFFING_ALLOCATED",
    ].includes(type)
  )
    return `/projects/${encodeURIComponent(entityId)}`
  return `/messages?request=${encodeURIComponent(requestId ?? "")}`
}

function NotificationIcon({ type, source }: { type: string; source: string }) {
  const props = { size: 15, "aria-hidden": true } as const
  if (type.startsWith("PAYMENT_")) return <CreditCard {...props} />
  if (type.startsWith("ATTENDANCE_")) return <Clock3 {...props} />
  if (type.startsWith("LEAVE_")) return <CalendarDays {...props} />
  if (type.startsWith("PROJECT_") || source === "Workload")
    return <FolderOpen {...props} />
  if (source === "Chats") return <MessageSquareText {...props} />
  return <ClipboardCheck {...props} />
}

export function WorkflowNotificationItem({
  item,
  time,
  timestamp,
  onRead,
}: {
  item: WorkflowNotification
  time: string
  timestamp: string
  onRead: (id: string) => void
}) {
  const account = usePortalAccount()
  const senderName =
    typeof item.senderName === "string" ? item.senderName.trim() : ""
  const sender =
    item.senderIsPerson !== true && senderName === "Converyn"
      ? "EXP Digital Solutions"
      : senderName
  const imageUrl =
    typeof item.senderImageUrl === "string" ? item.senderImageUrl : null
  const showAvatar =
    imageUrl?.startsWith("https://") ||
    (item.senderIsPerson === true && Boolean(sender))
  const source =
    (typeof item.source === "string" ? item.source.trim() : "") ||
    "EXP Digital Solutions"
  const subject = typeof item.subject === "string" ? item.subject.trim() : ""
  const unread = !item.readAt

  return (
    <DropdownMenuItem
      asChild
      className={cn(
        "grid cursor-pointer grid-cols-[34px_minmax(0,1fr)] items-start gap-3 rounded-[10px] py-2.5 pr-2.5 pl-7 whitespace-normal no-underline focus:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        unread && "bg-muted focus:bg-[var(--portal-hover,#eef1f8)]",
      )}
    >
      <Link
        href={
          approvalNotificationHref(item, account.role) ??
          workspaceNotificationHref(item, account.role) ??
          notificationHref(item)
        }
        onClick={() => {
          if (unread) onRead(item.id)
        }}
      >
        {unread && (
          <>
            <span className="sr-only">Unread</span>
            <span
              aria-hidden="true"
              className="absolute top-[23px] left-2.5 size-2 rounded-full bg-[var(--portal-ring,#294a9b)]"
            />
          </>
        )}
        {showAvatar ? (
          <Avatar name={sender} imageUrl={imageUrl} className="size-[34px]" />
        ) : (
          <span
            className={cn(
              "grid size-[34px] place-items-center rounded-[10px] text-[color:var(--portal-selected-text,#203f8c)]",
              unread
                ? "bg-[var(--portal-elevated,var(--background))]"
                : "bg-muted",
            )}
          >
            <NotificationIcon type={item.type} source={source} />
          </span>
        )}
        <span className="grid min-w-0 gap-1">
          <span className="flex items-baseline justify-between gap-2 text-[11px] leading-4">
            <span className="min-w-0 font-semibold wrap-anywhere text-[color:var(--portal-selected-text,#203f8c)]">
              {sender ? `From ${sender} · ${source}` : source}
            </span>
            <time
              dateTime={item.createdAt}
              title={timestamp}
              className="shrink-0 whitespace-nowrap text-muted-foreground"
            >
              {time}
            </time>
          </span>
          <span
            className={cn(
              "text-[13px] leading-[1.4] wrap-anywhere",
              unread
                ? "font-semibold text-foreground"
                : "text-muted-foreground",
            )}
          >
            {item.summary}
          </span>
          {subject && (
            <span
              className={cn(
                "w-fit max-w-full rounded-md px-2 py-0.5 text-[11px] leading-4 wrap-anywhere text-muted-foreground",
                unread
                  ? "bg-[var(--portal-elevated,var(--background))]"
                  : "bg-muted",
              )}
            >
              {subject}
            </span>
          )}
        </span>
      </Link>
    </DropdownMenuItem>
  )
}
