"use client"

import { useId, type ReactNode, type Ref } from "react"
import Link from "next/link"
import { ArrowLeft, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { focusRing } from "@/components/layout/styles"
import { SidePanel, SidePanelHeader } from "@/components/ui/side-panel"
import { cn } from "@/lib/utils"
import { Avatar } from "@/components/ui/avatar"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"

export function ConversationSurface({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "m-3 flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[13px] border border-[color:var(--portal-border,#dedede)] bg-background shadow-[0_2px_8px_rgb(20_30_50_/_11%)] max-[767px]:m-2",
        className,
      )}
    >
      <section
        aria-label={label}
        className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
      >
        {children}
      </section>
    </div>
  )
}

export function ConversationDetailsPanel({
  open,
  description,
  onClose,
  busy = false,
  children,
}: {
  open: boolean
  description: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
}) {
  return (
    <SidePanel
      open={open}
      busy={busy}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <SidePanelHeader
        title="Message details"
        description={description}
        closeLabel="Close message details"
        closeDisabled={busy}
      />
      {children}
    </SidePanel>
  )
}

export function ConversationHeader({
  name,
  imageUrl,
  subtitle,
  listHref,
  backLabel = "All conversations",
  showBack = false,
  actions,
  tabs,
  archived = false,
}: {
  name: string
  imageUrl?: string | null
  subtitle: ReactNode
  listHref: string
  backLabel?: string
  showBack?: boolean
  actions?: ReactNode
  tabs?: ReactNode
  archived?: boolean
}) {
  return (
    <header
      className={cn(
        "shrink-0 bg-background",
        !tabs && "border-b border-[color:var(--portal-border,#cbd5e1)]",
      )}
    >
      <div className="flex min-h-[68px] items-center gap-3 px-6 py-3 max-[767px]:gap-2 max-[767px]:px-4">
        <Link
          href={listHref}
          aria-label={backLabel}
          className={cn(
            "size-8 shrink-0 items-center justify-center rounded-full text-[color:var(--portal-secondary-text,#52627a)] hover:bg-[var(--portal-hover,#f1f1ee)]",
            showBack ? "flex" : "hidden max-[767px]:flex",
            focusRing,
          )}
        >
          <ArrowLeft size={17} aria-hidden="true" />
        </Link>
        <Avatar name={name} imageUrl={imageUrl} className="size-8" />
        <div className="min-w-0 flex-1">
          <h2 className="m-0 truncate text-sm font-semibold text-[color:var(--portal-foreground,#182235)]">
            {name}
          </h2>
          <p className="mt-0.5 mb-0 truncate text-xs text-[color:var(--portal-muted-foreground,#8791a2)]">
            {subtitle}
          </p>
          {archived && (
            <span className="mt-1 inline-flex rounded-full bg-[var(--portal-elevated,#edf1f6)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
              Archived · Read-only
            </span>
          )}
        </div>
        {actions}
      </div>
      {tabs}
    </header>
  )
}

export function ConversationMessage({
  messageId,
  own,
  name,
  createdAt,
  edited = false,
  imageUrl,
  grouped,
  groupedWithNext,
  showSender = false,
  actions,
  reply,
  highlighted = false,
  cardClassName,
  children,
}: {
  messageId: string
  own: boolean
  name: string
  createdAt?: string
  edited?: boolean
  imageUrl?: string | null
  grouped: boolean
  groupedWithNext: boolean
  showSender?: boolean
  actions?: ReactNode
  reply?: ReactNode
  highlighted?: boolean
  cardClassName?: string
  children: ReactNode
}) {
  const { formatTime } = useDatePreferences()
  return (
    <article
      data-conversation-message-id={messageId}
      className={cn(
        "group/message relative flex w-fit max-w-[85%] items-end gap-2 pb-1 max-[767px]:max-w-[92%]",
        cardClassName && "max-[767px]:w-full max-[767px]:max-w-full",
        grouped ? "mt-1" : "mt-4",
        own ? "ml-auto flex-row-reverse" : "mr-auto",
      )}
    >
      {!own && (
        <Avatar
          name={name}
          imageUrl={imageUrl}
          className={cn(
            "size-7",
            createdAt && "mb-5",
            groupedWithNext && "invisible",
          )}
        />
      )}
      <div
        className={cn(
          "min-w-0 max-w-full",
          cardClassName && "[&_section]:my-0",
          cardClassName,
        )}
      >
        <p
          className={
            showSender && !own
              ? "mt-0 mb-1 text-[10px] font-medium text-[color:var(--portal-secondary-text,#52627a)]"
              : "sr-only"
          }
        >
          {own ? "You" : name}
        </p>
        {reply}
        <div
          className={cn("flex items-center gap-2", own && "flex-row-reverse")}
        >
          {createdAt ? (
            <div
              className={cn(
                "relative min-w-0 rounded-lg",
                cardClassName ? "w-full" : "w-fit",
                highlighted &&
                  "ring-2 ring-[color:var(--portal-ring,#9eafd5)] ring-offset-2 ring-offset-background",
              )}
            >
              {children}
            </div>
          ) : (
            children
          )}
          {actions}
        </div>
        {createdAt && (
          <div
            className={cn(
              "mt-1 flex items-center gap-1 text-[10px] leading-4 text-[color:var(--portal-muted-foreground,#8791a2)]",
              own && "justify-end",
            )}
          >
            {edited && <span>Edited ·</span>}
            <time dateTime={createdAt}>{formatTime(createdAt)}</time>
          </div>
        )}
      </div>
    </article>
  )
}

export function ConversationBubble({
  own,
  deleted = false,
  body,
}: {
  own: boolean
  deleted?: boolean
  body: string | null
}) {
  return (
    <div className="relative w-fit max-w-full">
      <p
        className={cn(
          "m-0 rounded-2xl px-3.5 py-2.5 text-[13px] leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]",
          deleted
            ? "border border-dashed border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,#f6f8fc)] text-[color:var(--portal-secondary-text,#52627a)]"
            : own
              ? "rounded-br-md bg-[var(--portal-brand,#203f8c)] text-white"
              : "rounded-bl-md bg-[var(--portal-elevated,#dfe4eb)] text-[color:var(--portal-foreground,#182235)]",
          deleted && "w-fit max-w-full py-1.5 italic",
          deleted && own && "ml-auto",
        )}
      >
        {deleted ? "This message was deleted" : body}
      </p>
    </div>
  )
}

/** Used inside each conversation's form so transport and tools stay scoped. */
export function ConversationComposer({
  id,
  inputRef,
  label = "Message",
  draft,
  onDraftChange,
  sending,
  canSend,
  sendDisabled = false,
  tools,
  children,
  sendError,
  hint,
}: {
  id?: string
  inputRef?: Ref<HTMLTextAreaElement>
  label?: string
  draft: string
  onDraftChange: (value: string) => void
  sending: boolean
  canSend: boolean
  sendDisabled?: boolean
  tools?: ReactNode
  children?: ReactNode
  sendError?: string
  hint?: string
}) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <>
      {children}
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      {/* Admins have the Atlas button in this corner; keep Send clear of it. */}
      <div className="flex items-center gap-2 in-data-[role=ADMIN]:pr-16 in-data-[role=SUPERADMIN]:pr-16">
        {tools}
        <div className="flex min-w-0 flex-1 items-end gap-2 rounded-2xl border border-[color:var(--portal-border,#e8e9eb)] bg-[var(--portal-elevated,#fafaf9)] p-2">
          <textarea
            ref={inputRef}
            id={inputId}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            maxLength={4000}
            rows={1}
            disabled={sending || !canSend}
            placeholder="Write a message…"
            onKeyDown={(event) => {
              if (
                event.key !== "Enter" ||
                event.shiftKey ||
                event.nativeEvent.isComposing
              )
                return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
            className="block min-h-9 max-h-32 min-w-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-2 py-2 text-xs leading-5 focus-visible:outline-none disabled:opacity-50"
          />
          <Button
            type="submit"
            aria-label={sending ? "Sending…" : "Send message"}
            variant="brand"
            className="size-9 shrink-0 rounded-full p-0"
            disabled={!draft.trim() || !canSend || sendDisabled || sending}
          >
            <Send
              size={15}
              aria-hidden="true"
              className="translate-x-[-1px] translate-y-[1px]"
            />
          </Button>
        </div>
      </div>
      {sendError && (
        <p
          role="status"
          className="mt-2 text-xs text-[color:var(--portal-secondary-text,#52627a)]"
        >
          Your text is saved here so you can retry.
        </p>
      )}
      <div className="mt-1.5 px-1 text-[9px] text-[color:var(--portal-muted-foreground,#8791a2)]">
        {draft.length}/4000{hint ? ` · ${hint}` : ""}
      </div>
    </>
  )
}
