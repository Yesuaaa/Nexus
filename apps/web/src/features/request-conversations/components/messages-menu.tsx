"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useState, type RefObject } from "react"
import { MessageCircle } from "lucide-react"
import { Avatar } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  topbarDropdownViewportPadding,
  topbarInboxBadgeClass,
  topbarInboxClass,
  topbarInboxFilterClass,
  topbarInboxItemClass,
  topbarInboxTriggerClass,
} from "@/components/ui/dropdown-styles"
import { useTopbarDropdown } from "@/components/ui/use-topbar-dropdown"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import type { Account } from "@/features/auth/model/types"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import { useWorkspaceModuleId } from "@/features/workspaces/providers/workspace-provider"
import { cn } from "@/lib/utils"
import {
  getMessagesView,
  messagesViewHref,
  type MessagesView,
} from "../model/messages-view"
import { useRecentChats } from "../hooks/use-recent-chats"

type MessagesMenuProps = {
  alignTo: RefObject<HTMLDivElement | null>
  inquiryUnreadCount: number
}

const chatCategories = [
  { value: "all", label: "All" },
  { value: "project", label: "Projects" },
  { value: "service", label: "Services" },
  { value: "internal", label: "Internal" },
] as const

function AccountMessagesMenu({
  account,
  alignTo,
  inquiryUnreadCount,
  view,
  inboxKind,
}: MessagesMenuProps & {
  account: Account
  view: MessagesView
  inboxKind: MessagesView | null
}) {
  const [open, setOpen] = useState(false)
  const [category, setCategory] = useState<MessagesView | "all">("all")
  const [unreadOnly, setUnreadOnly] = useState(false)
  const {
    triggerRef,
    placement,
    updateAlignment,
    onPointerDownOutside,
    onCloseAutoFocus,
  } = useTopbarDropdown(alignTo, open)
  const { formatDate, formatDateTime } = useDatePreferences()
  const { chats, unreadByCategory, loading, error } = useRecentChats(
    account,
    inboxKind,
    open,
  )
  const unreadCounts = {
    ...unreadByCategory,
    service: unreadByCategory.service + inquiryUnreadCount,
  }
  const unreadCount =
    unreadCounts.service + unreadCounts.project + unreadCounts.internal
  const visibleChats = chats
    .filter(
      (chat) =>
        (category === "all" || chat.category === category) &&
        (!unreadOnly || chat.unread),
    )
    .slice(0, 5)

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) updateAlignment()
        setOpen(nextOpen)
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`Messages${unreadCount ? `, ${unreadCount} unread` : ""}`}
          className={`${topbarInboxTriggerClass} group`}
        >
          <MessageCircle
            size={18}
            strokeWidth={1.75}
            aria-hidden="true"
            className="fill-transparent transition-[fill] duration-200 ease-out group-data-[state=open]:fill-current motion-reduce:transition-none"
          />
          {unreadCount > 0 && (
            <span aria-hidden="true" className={topbarInboxBadgeClass}>
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        data-messages-menu
        onPointerDownOutside={onPointerDownOutside}
        onCloseAutoFocus={onCloseAutoFocus}
        align="end"
        alignOffset={placement?.offset ?? 0}
        sideOffset={8}
        collisionPadding={topbarDropdownViewportPadding}
        style={{ maxWidth: placement?.maxWidth }}
        className={topbarInboxClass}
      >
        <div className="shrink-0 border-b border-border px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <p className="m-0 text-base leading-6 font-semibold">Messages</p>
            {unreadCount > 0 && (
              <span className="rounded-full bg-muted px-2 text-[11px] leading-4 font-semibold whitespace-nowrap text-[color:var(--portal-selected-text,#203f8c)]">
                {unreadCount} new
              </span>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <DropdownMenuGroup
              aria-label="Chat category"
              className="flex flex-wrap items-center gap-1"
            >
              {chatCategories.map(({ value, label }) => (
                <DropdownMenuItem
                  key={value}
                  role="menuitemradio"
                  aria-checked={category === value}
                  onSelect={(event) => {
                    event.preventDefault()
                    setCategory(value)
                  }}
                  className={topbarInboxFilterClass}
                >
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuItem
              role="menuitemcheckbox"
              aria-checked={unreadOnly}
              onSelect={(event) => {
                event.preventDefault()
                setUnreadOnly((current) => !current)
              }}
              className={topbarInboxFilterClass}
            >
              Unread (
              {category === "all" ? unreadCount : unreadCounts[category]})
            </DropdownMenuItem>
          </div>
        </div>
        <DropdownMenuGroup
          aria-label="Recent chats"
          className="min-h-0 space-y-0.5 overflow-y-auto overscroll-contain px-1.5 py-2"
        >
          {visibleChats.map((chat) => (
            <DropdownMenuItem
              asChild
              key={chat.href}
              className={cn(
                topbarInboxItemClass,
                "pl-2.5",
                chat.unread &&
                  "bg-muted focus:bg-[var(--portal-hover,#eef1f8)]",
              )}
            >
              <Link href={chat.href}>
                <span className="relative">
                  <Avatar
                    name={chat.name}
                    imageUrl={chat.imageUrl}
                    className="size-[34px]"
                  />
                  {chat.unread && (
                    <>
                      <span className="sr-only">Unread</span>
                      <span
                        aria-hidden="true"
                        className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-muted bg-[var(--portal-ring,#294a9b)]"
                      />
                    </>
                  )}
                </span>
                <span className="grid min-w-0 gap-1">
                  <span className="flex items-baseline justify-between gap-2 text-[11px] leading-4">
                    <span className="min-w-0 truncate font-semibold text-[color:var(--portal-selected-text,#203f8c)]">
                      {chat.name}
                    </span>
                    {chat.updatedAt && (
                      <time
                        dateTime={chat.updatedAt}
                        title={formatDateTime(chat.updatedAt)}
                        className="shrink-0 whitespace-nowrap text-muted-foreground"
                      >
                        {formatDate(chat.updatedAt)}
                      </time>
                    )}
                  </span>
                  <span
                    className={cn(
                      "line-clamp-2 text-[13px] leading-[1.4] wrap-anywhere",
                      chat.unread
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {chat.preview}
                  </span>
                </span>
              </Link>
            </DropdownMenuItem>
          ))}
          {(!visibleChats.length || error) && (
            <p
              role="status"
              className="m-0 px-3 py-5 text-xs text-muted-foreground"
            >
              {error
                ? visibleChats.length
                  ? "Some chats couldn’t be loaded."
                  : "Couldn’t load chats."
                : loading
                  ? "Loading chats…"
                  : unreadOnly
                    ? "No recent unread chats."
                    : "No recent chats."}
            </p>
          )}
        </DropdownMenuGroup>
        <div className="shrink-0 border-t border-border p-1.5">
          <DropdownMenuItem
            asChild
            className="min-h-8 cursor-pointer justify-center rounded-lg text-xs font-semibold text-[color:var(--portal-selected-text,#203f8c)] focus:bg-muted focus:text-[color:var(--portal-selected-text,#203f8c)]"
          >
            <Link
              href={
                account.role === "USER" && view === "service"
                  ? "/messages"
                  : messagesViewHref(view)
              }
            >
              View all messages
            </Link>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function MessagesMenu(props: MessagesMenuProps) {
  const account = usePortalAccount()
  const moduleId = useWorkspaceModuleId()
  const pathname = usePathname()
  const params = useSearchParams()
  const view = getMessagesView(
    account,
    moduleId,
    pathname === "/messages"
      ? {
          internal: params.get("mode") === "internal" || params.has("internal"),
          project:
            params.get("mode") === "projects" ||
            params.has("project") ||
            (params.get("scope") === "project" && !params.has("request")),
          service: params.has("request") || params.get("scope") === "service",
        }
      : {},
  )
  return (
    <AccountMessagesMenu
      {...props}
      key={account.id}
      account={account}
      view={view}
      inboxKind={
        pathname === "/messages" && params.get("mode") !== "inquiry"
          ? view
          : null
      }
    />
  )
}
