"use client"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import {
  Check,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Reply,
  Trash2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { FormTextarea } from "@/components/ui/form-input"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import {
  DropdownMenu,
  DropdownMenuArrow,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import { focusRing } from "@/components/layout/styles"
import { errorMessage } from "@/lib/error-message"
import { serverNow } from "@/lib/server-clock"
import { sileo } from "@/lib/toast"
import { cn } from "@/lib/utils"
import type { RequestMessage } from "../api/request-conversations-api"
import { editWindow, unsendWindow } from "../model/message-window"
import { ConversationBubble } from "../components/conversation-ui"

function MessageDeletionCountdown({ purgeAt }: { purgeAt: string | null }) {
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null)

  useEffect(() => {
    if (!purgeAt) return
    const update = () =>
      setDaysRemaining(
        Math.max(
          0,
          Math.ceil((new Date(purgeAt).getTime() - Date.now()) / 86_400_000),
        ),
      )
    update()
    const timer = window.setInterval(update, 60 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [purgeAt])

  const label =
    daysRemaining === null
      ? "Permanent deletion scheduled"
      : daysRemaining === 0
        ? "Permanent deletion is due"
        : `Permanently deleted in ${daysRemaining} ${daysRemaining === 1 ? "day" : "days"}`

  return (
    <span className="text-[11px] text-[color:var(--portal-muted-foreground,#8791a2)]">
      {label}
    </span>
  )
}

export function useMessageActions({
  accountId,
  canSend,
  history,
  replyTargetId,
  setReplyTargetId,
  sending,
  olderLoading,
  loadOlder,
  logRef,
  followLatestRef,
  changeMessage,
  onChanged,
  reload,
}: {
  accountId: string
  canSend: boolean
  history: { messages: RequestMessage[] } | null
  replyTargetId: string | undefined
  setReplyTargetId: (id: string | undefined) => void
  sending: boolean
  olderLoading: boolean
  loadOlder: (id: string) => Promise<boolean>
  logRef: RefObject<HTMLDivElement | null>
  followLatestRef: RefObject<boolean>
  changeMessage: (id: string, body: string | null) => Promise<RequestMessage>
  onChanged: (message: RequestMessage) => void
  reload: () => void
}) {
  const { formatTime } = useDatePreferences()
  const [messageJump, setMessageJump] = useState<{ id: string } | null>(null)
  const focusReplyComposer = useRef(false)
  const messageInputRef = useRef<HTMLTextAreaElement>(null)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editingMessageBody, setEditingMessageBody] = useState("")
  function cancelEditing() {
    setEditingMessageId(null)
    setEditingMessageBody("")
  }
  const [messageActionBusy, setMessageActionBusy] = useState(false)
  const [messageClock, setMessageClock] = useState(serverNow)
  const [deleteTarget, setDeleteTarget] = useState<RequestMessage | null>(null)
  const [deleteError, setDeleteError] = useState("")

  const messagesById = new Map(
    history?.messages.map((message) => [message.id, message]),
  )
  const replyTarget = replyTargetId
    ? messagesById.get(replyTargetId)
    : undefined
  const replyUnavailable = Boolean(
    replyTargetId && (!replyTarget || replyTarget.deletedAt),
  )

  async function jumpToMessage(id: string) {
    if (messagesById.has(id) || (await loadOlder(id))) setMessageJump({ id })
  }

  useLayoutEffect(() => {
    if (!messageJump) return
    const log = logRef.current
    const message = log?.querySelector(
      `[data-conversation-message-id="${CSS.escape(messageJump.id)}"]`,
    )
    if (!log || !message) return
    followLatestRef.current = false
    const bounds = message.getBoundingClientRect()
    log.scrollTop +=
      bounds.top -
      log.getBoundingClientRect().top -
      (log.clientHeight - bounds.height) / 2
    const timer = window.setTimeout(() => setMessageJump(null), 1800)
    return () => window.clearTimeout(timer)
  }, [messageJump, logRef, followLatestRef])

  const nextMessageExpiry = history?.messages.reduce((next, message) => {
    if (message.sender.id !== accountId || message.deletedAt) return next
    const sentAt = Date.parse(message.createdAt)
    for (const expires of [sentAt + unsendWindow, sentAt + editWindow]) {
      if (expires > messageClock) next = Math.min(next, expires)
    }
    return next
  }, Infinity)
  useEffect(() => {
    if (nextMessageExpiry === undefined || !Number.isFinite(nextMessageExpiry))
      return
    const timer = window.setTimeout(
      () => setMessageClock(serverNow()),
      Math.max(0, nextMessageExpiry - serverNow()),
    )
    return () => window.clearTimeout(timer)
  }, [nextMessageExpiry])

  async function change(id: string, body: string | null) {
    setMessageActionBusy(true)
    setDeleteError("")
    try {
      onChanged(await changeMessage(id, body))
      cancelEditing()
      setDeleteTarget(null)
    } catch (reason) {
      const message = errorMessage(
        reason,
        body === null
          ? "Couldn't unsend this message."
          : "Couldn't edit this message.",
      )
      if (body === null) setDeleteError(message)
      else sileo.error({ title: "Message not saved", description: message })
      reload()
    } finally {
      setMessageActionBusy(false)
    }
  }
  function forMessage(
    message: RequestMessage,
    participantName: string,
    children?: ReactNode,
  ) {
    const own = message.sender.id === accountId
    const date = new Date(message.createdAt)
    const deleted = Boolean(message.deletedAt)
    const canReply =
      canSend &&
      !deleted &&
      message.canReply !== false &&
      message.deliverable?.kind !== "submission"
    const canManageMessage =
      canReply &&
      own &&
      !message.deliverable &&
      !message.meeting &&
      !message.paymentReminder
    const canEdit =
      canManageMessage && date.getTime() + editWindow > messageClock
    const canUnsend =
      canManageMessage && date.getTime() + unsendWindow > messageClock
    const editing = canManageMessage && editingMessageId === message.id
    const original =
      message.replyTo &&
      (messagesById.get(message.replyTo.id) ?? message.replyTo)
    return {
      createdAt: editing ? undefined : message.createdAt,
      edited: !deleted && !editing && Boolean(message.editedAt),
      highlighted:
        replyTargetId === message.id || messageJump?.id === message.id,
      reply: !deleted && original && (
        <div className={cn("mb-3 max-w-full", own && "text-right")}>
          <p className="mb-1 px-1 text-[10px] font-medium text-[color:var(--portal-muted-foreground,#718096)]">
            {own ? "You replied to" : "Replied to"}{" "}
            {original.sender.fullName || "Participant"}
          </p>
          <button
            type="button"
            aria-label={`Jump to original message from ${original.sender.fullName || "participant"}`}
            className={cn(
              "relative inline-block max-w-[calc(100%-24px)] cursor-pointer rounded-2xl bg-[var(--portal-neutral-surface,#e8ebf0)] px-3 py-2 text-left text-xs leading-4 text-[color:var(--portal-secondary-text,#596579)] transition-colors hover:bg-[var(--portal-hover,#dce2ea)] disabled:cursor-default before:pointer-events-none before:absolute before:top-1/2 before:-bottom-2 before:w-3 before:border-t-2 before:border-[color:var(--portal-control-track,#aab5c4)]",
              own
                ? "mr-6 before:-right-4 before:rounded-tr-xl before:border-r-2"
                : "ml-6 before:-left-4 before:rounded-tl-xl before:border-l-2",
              focusRing,
            )}
            disabled={
              Boolean(original.deletedAt) ||
              (olderLoading && !messagesById.has(original.id))
            }
            onClick={() => void jumpToMessage(original.id)}
          >
            <span className="line-clamp-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
              {original.deletedAt
                ? "Message deleted"
                : original.body || "Attachment"}
            </span>
          </button>
        </div>
      ),
      actions:
        canReply && !editing ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                aria-label={
                  own
                    ? `Actions for your message at ${formatTime(date)}`
                    : `Actions for message from ${message.sender.fullName || participantName} at ${formatTime(date)}`
                }
                className="size-10 shrink-0 border-0 bg-transparent p-0 text-[color:var(--portal-secondary-text,#52627a)] hover:bg-[var(--portal-hover,#f1f4fa)] [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/message:opacity-100 [@media(hover:hover)]:group-focus-within/message:opacity-100 [@media(hover:hover)]:data-[state=open]:opacity-100"
              >
                <MoreHorizontal size={16} aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              align="end"
              sideOffset={8}
              onCloseAutoFocus={(event) => {
                if (!focusReplyComposer.current) return
                event.preventDefault()
                focusReplyComposer.current = false
                messageInputRef.current?.focus()
              }}
              className="min-w-36 overflow-visible rounded-xl border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-0 text-[color:var(--portal-foreground,#203047)] shadow-[0_12px_30px_rgb(18_36_73_/_16%)]"
            >
              <DropdownMenuArrow
                className="relative -top-0.5 fill-[var(--portal-elevated,white)]"
                width={14}
                height={7}
              />
              <DropdownMenuItem
                disabled={sending}
                className="min-h-10 cursor-pointer gap-2 rounded-md px-2.5 text-xs font-medium focus:bg-[var(--portal-hover,#f1f4fa)] focus:text-[color:var(--portal-selected-text,#203f8c)]"
                onSelect={() => {
                  focusReplyComposer.current = true
                  setReplyTargetId(message.id)
                }}
              >
                <Reply aria-hidden="true" />
                Reply
              </DropdownMenuItem>
              {(canEdit || canUnsend) && (
                <>
                  {canEdit && (
                    <DropdownMenuItem
                      className="min-h-10 cursor-pointer gap-2 rounded-md px-2.5 text-xs font-medium focus:bg-[var(--portal-hover,#f1f4fa)] focus:text-[color:var(--portal-selected-text,#203f8c)]"
                      onSelect={() => {
                        setEditingMessageId(message.id)
                        setEditingMessageBody(message.body || "")
                      }}
                    >
                      <Pencil aria-hidden="true" />
                      Edit message
                    </DropdownMenuItem>
                  )}
                  {canUnsend && (
                    <DropdownMenuItem
                      className="min-h-10 cursor-pointer gap-2 rounded-md px-2.5 text-xs font-medium text-[color:var(--portal-danger,#b91c1c)] focus:bg-[var(--portal-danger-hover,#fef2f2)] focus:text-[color:var(--portal-danger,#b91c1c)]"
                      onSelect={() => {
                        setDeleteTarget(message)
                        setDeleteError("")
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                      Unsend message
                    </DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
      children: (
        <>
          {editing ? (
            <Form
              className="w-[min(70vw,480px)] max-w-full"
              onSubmit={(event) => {
                event.preventDefault()
                if (canEdit && editingMessageBody.trim())
                  void change(message.id, editingMessageBody.trim())
              }}
            >
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="size-10 shrink-0 rounded-full border-[color:var(--portal-control-border,#dce3ee)] bg-[var(--portal-elevated,#f1f4fa)] p-0 text-[color:var(--portal-secondary-text,#52627a)]"
                  aria-label="Cancel editing"
                  disabled={messageActionBusy}
                  onClick={cancelEditing}
                >
                  <X size={18} aria-hidden="true" />
                </Button>
                <label
                  htmlFor={`edit-message-${message.id}`}
                  className="sr-only"
                >
                  Edit message
                </label>
                <FormTextarea
                  id={`edit-message-${message.id}`}
                  autoFocus
                  rows={1}
                  maxLength={4000}
                  value={editingMessageBody}
                  className="min-h-10 max-h-32 min-w-0 flex-1 resize-none rounded-3xl border-[color:var(--portal-control-border,#dce3ee)] bg-[var(--portal-elevated,#f1f4fa)] px-4 py-2.5 text-sm leading-5"
                  onChange={(event) =>
                    setEditingMessageBody(event.target.value)
                  }
                  onKeyDown={(event) => {
                    if (
                      event.key === "Escape" &&
                      !event.nativeEvent.isComposing &&
                      !messageActionBusy
                    ) {
                      event.preventDefault()
                      event.stopPropagation()
                      cancelEditing()
                      return
                    }
                    if (
                      event.key !== "Enter" ||
                      event.shiftKey ||
                      event.nativeEvent.isComposing
                    )
                      return
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }}
                />
                <Button
                  type="submit"
                  variant="brand"
                  className="size-10 shrink-0 rounded-full p-0"
                  aria-label={
                    messageActionBusy ? "Saving message" : "Save message"
                  }
                  disabled={
                    messageActionBusy || !canEdit || !editingMessageBody.trim()
                  }
                >
                  {messageActionBusy ? (
                    <LoaderCircle
                      size={16}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Check size={18} aria-hidden="true" />
                  )}
                </Button>
              </div>
              {!canEdit && (
                <p
                  role="status"
                  className="mt-2 text-xs text-[color:var(--portal-secondary-text,#52627a)]"
                >
                  The 15-minute editing window has ended. Copy your changes
                  before closing.
                </p>
              )}
            </Form>
          ) : (
            (children ?? (
              <ConversationBubble
                own={own}
                deleted={deleted}
                body={message.body}
              />
            ))
          )}
          {deleted ? (
            <div
              className={cn(
                "mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1",
                own && "justify-end",
              )}
            >
              <MessageDeletionCountdown purgeAt={message.purgeAt} />
            </div>
          ) : null}
        </>
      ),
    }
  }
  return {
    forMessage,
    messageInputRef,
    replyUnavailable,
    composerPreview: (
      <>
        {replyTargetId && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border-l-2 border-[color:var(--portal-ring,#9eafd5)] bg-[var(--portal-selected,#edf1f8)] py-1 pr-1 pl-3 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
            <Reply
              size={16}
              className="shrink-0 text-[color:var(--portal-selected-text,#294a9b)]"
              aria-hidden="true"
            />
            <div role="status" className="min-w-0 flex-1">
              {replyUnavailable ? (
                "Original message unavailable"
              ) : (
                <>
                  <p>
                    Replying to{" "}
                    <strong className="text-[color:var(--portal-selected-text,#294a9b)]">
                      {replyTarget?.sender.fullName || "Participant"}
                    </strong>
                  </p>
                  <p className="truncate">{replyTarget?.body}</p>
                </>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              aria-label="Cancel reply"
              disabled={sending}
              className="size-8 shrink-0 border-0 bg-transparent p-0 text-[color:var(--portal-secondary-text,#52627a)] hover:bg-[var(--portal-hover,#e7edf8)]"
              onClick={() => {
                setReplyTargetId(undefined)
                messageInputRef.current?.focus()
              }}
            >
              <X size={15} aria-hidden="true" />
            </Button>
          </div>
        )}
      </>
    ),
    confirmation: (
      <>
        {deleteTarget && (
          <ConfirmationDialog
            title="Unsend this message?"
            subject="Your message"
            description="Its text will be removed from the conversation immediately. A deletion notice will remain for 30 days before it is permanently removed."
            confirmLabel="Unsend message"
            pendingLabel="Deleting…"
            pending={messageActionBusy}
            error={deleteError}
            onClose={() => setDeleteTarget(null)}
            onConfirm={() => void change(deleteTarget.id, null)}
          />
        )}
      </>
    ),
  }
}
