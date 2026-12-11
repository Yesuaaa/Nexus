"use client"

import { Form } from "@/components/ui/form"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"

import { useCallback, useEffect, useRef, useState } from "react"
import { Info } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  DataTableEmptyState,
  DataTableErrorState,
} from "@/components/ui/responsive-data-table"
import { focusRing } from "@/components/layout/styles"
import { cn } from "@/lib/utils"
import { Tabs } from "@/components/ui/tabs"
import { WorkflowContextPanel } from "@/features/request-workflow/components/workflow-context-panel"
import {
  ConversationSurface,
  ConversationDetailsPanel,
  ConversationHeader,
  ConversationMessage,
  ConversationComposer,
} from "./conversation-ui"
import { ProjectConversationContext } from "./project-conversation-context"
import { ProjectConversationTools } from "./project-conversation-tools"
import { ProjectDeliverableMessage } from "./project-deliverable-message"
import { ProjectBalanceReminder } from "./project-balance-payment"
import { ProjectAttachmentMessage } from "./project-attachment"
import { ConversationMeetingCard } from "./conversation-meetings"
import { updateProjectMeeting } from "../api/project-conversations-api"
import {
  getInternalConversation,
  markInternalConversationRead,
  sendInternalMessage,
  internalMessageActions,
  type InternalConversationHistory,
} from "../api/internal-conversations-api"
import type { RequestMessage } from "../api/request-conversations-api"
import {
  isLostConversationAccess,
  useConversationThread,
} from "../hooks/use-conversation-thread"
import { useMessageActions } from "../hooks/use-message-actions"
import { TypingBubble, useTypingIndicator } from "../hooks/use-typing-indicator"
import { errorMessage } from "@/lib/error-message"
import { watchVisibleRefresh } from "@/lib/visible-refresh"

type InternalConversationProps = {
  conversationId: string
  listHref?: string
  backLabel?: string
  showBack?: boolean
  participantName?: string
  kind?: "internal" | "project"
  transport?: {
    getHistory: typeof getInternalConversation
    markRead: typeof markInternalConversationRead
    sendMessage: typeof sendInternalMessage
    changeMessage: typeof internalMessageActions.changeMessage
    refreshMessages: typeof internalMessageActions.refreshMessages
  }
  onLatestMessage?: (id: string, message: RequestMessage) => void
  onConversationRead?: (
    id: string,
    unreadCount: number,
    conversationUnreadCount: number,
  ) => void
}

export function InternalConversation(props: InternalConversationProps) {
  return (
    <InternalConversationPanel
      key={`${props.kind ?? "internal"}:${props.conversationId}`}
      {...props}
    />
  )
}

function InternalConversationPanel({
  conversationId,
  listHref = "/messages?mode=internal",
  backLabel,
  showBack,
  participantName,
  onLatestMessage,
  onConversationRead,
  kind = "internal",
  transport,
}: InternalConversationProps) {
  const getHistory = transport?.getHistory ?? getInternalConversation
  const markRead = transport?.markRead ?? markInternalConversationRead
  const sendMessage = transport?.sendMessage ?? sendInternalMessage
  const { changeMessage, refreshMessages } = transport ?? internalMessageActions
  const conversationLabel =
    kind === "project" ? "Project conversation" : "Internal conversation"
  const { formatDate } = useDatePreferences()

  const account = usePortalAccount()
  const isClient = account.role === "USER"
  const [accessLost, setAccessLost] = useState(false)
  const accessRevoked = useRef(false)
  const {
    history,
    setHistory,
    error,
    setError,
    revision,
    reload,
    draft,
    setDraft,
    discardDraft,
    replyTargetId,
    setReplyTargetId,
    sending,
    sendError,
    olderLoading,
    loadOlder,
    submit,
    logRef,
    followLatestRef,
    onLogScroll,
    refreshLoadedHistory,
    updateMessage,
  } = useConversationThread<InternalConversationHistory>({
    loadOlderPage: (cursor, signal) =>
      getHistory(conversationId, cursor, signal),
    draftKey: `${account.id}:${kind}:${conversationId}`,
    send: (body, key, _thread, replyToId) =>
      sendMessage(conversationId, body, key, replyToId),
    readConversationId: () => conversationId,
    markRead,
    onConversationRead,
    onSent: (message) => onLatestMessage?.(conversationId, message),
    onAccessLost: () => revokeAccess(),
  })
  const messageActions = useMessageActions({
    accountId: account.id,
    canSend: Boolean(history?.canSend),
    history,
    replyTargetId,
    setReplyTargetId,
    sending,
    olderLoading,
    loadOlder,
    logRef,
    followLatestRef,
    reload,
    changeMessage: (id, body) => changeMessage(conversationId, id, body),
    onChanged: (message) => {
      updateMessage(message)
      if (history?.messages.at(-1)?.id === message.id)
        onLatestMessage?.(conversationId, message)
    },
  })
  const revokeAccess = useCallback(() => {
    accessRevoked.current = true
    setHistory(null)
    discardDraft()
    setAccessLost(true)
  }, [discardDraft, setHistory])
  const typingIndicator = useTypingIndicator(
    kind === "project" ? "project" : "internal",
    conversationId,
    Boolean(history?.canSend),
    {
      watchHistory: Boolean(history),
      onMessagesChanged: reload,
      onAccessRevoked: revokeAccess,
    },
  )
  const [contextPanelOpen, setContextPanelOpen] = useState(false)

  useEffect(() => {
    if (accessLost) return
    const controller = new AbortController()
    let active = true
    let loading = false
    async function refresh() {
      if (loading || accessRevoked.current) return
      loading = true
      try {
        const result = await getHistory(
          conversationId,
          undefined,
          controller.signal,
        )
        if (active && !accessRevoked.current) {
          await refreshLoadedHistory(result, controller.signal, (ids, signal) =>
            refreshMessages(conversationId, ids, signal),
          )
          if (!active || accessRevoked.current) return
          setError("")
          const latest = result.messages.at(-1)
          if (latest) onLatestMessage?.(conversationId, latest)
        }
      } catch (reason) {
        if (active && !controller.signal.aborted && !accessRevoked.current) {
          if (isLostConversationAccess(reason)) {
            revokeAccess()
            return
          }
          setError(
            errorMessage(reason, "Couldn't load this internal conversation."),
          )
        }
      } finally {
        loading = false
      }
    }
    void refresh()
    const stopRefresh = watchVisibleRefresh(() => void refresh())
    return () => {
      active = false
      controller.abort()
      stopRefresh()
    }
  }, [
    accessLost,
    conversationId,
    revision,
    getHistory,
    refreshMessages,
    refreshLoadedHistory,
    onLatestMessage,
    setHistory,
    setError,
    revokeAccess,
  ])

  useEffect(() => {
    if (followLatestRef.current && logRef.current)
      logRef.current.scrollTop = logRef.current.scrollHeight
  }, [history?.messages, followLatestRef, logRef])

  const name =
    participantName ||
    history?.conversation.fullName?.trim() ||
    (kind === "project" ? "Project team" : "Internal contact")
  const timeline = history?.messages ?? []

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden",
        kind !== "project" && "bg-background",
      )}
    >
      <div className="flex min-h-0 min-w-0 flex-1">
        <ConversationSurface
          label={conversationLabel}
          className="m-0 max-[767px]:m-0"
        >
          <ConversationHeader
            listHref={listHref}
            showBack={showBack}
            backLabel={
              backLabel ??
              (kind === "project"
                ? "All project conversations"
                : "All internal conversations")
            }
            name={name}
            imageUrl={history?.conversation.imageUrl}
            archived={history?.archived}
            subtitle={
              kind === "project" && history?.participants
                ? `${history.participants.length} ${history.participants.length === 1 ? "person" : "people"}`
                : history?.participants
                  ? history.participants
                      .map((person) => person.fullName || "Participant")
                      .join(", ")
                  : history?.conversation.position ||
                    history?.conversation.department?.name ||
                    (kind === "project" ? "Project chat" : "Internal chat")
            }
            actions={
              kind === "project" &&
              history?.project &&
              history?.participants && (
                <button
                  type="button"
                  aria-label={
                    contextPanelOpen
                      ? "Show messages"
                      : "Show project information"
                  }
                  aria-expanded={contextPanelOpen}
                  aria-controls={`project-context-${conversationId}`}
                  className={cn(
                    "grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 transition-colors duration-150",
                    contextPanelOpen
                      ? "text-[color:var(--portal-selected-text,#294a9b)] hover:text-[color:var(--portal-selected-text,#203f8c)]"
                      : "text-[color:var(--portal-muted-foreground,#7c8ba5)] hover:text-[color:var(--portal-selected-text,#294a9b)]",
                    focusRing,
                  )}
                  onClick={() => setContextPanelOpen(!contextPanelOpen)}
                >
                  <Info size={17} aria-hidden="true" />
                </button>
              )
            }
          />
          <div className="flex min-h-0 flex-1 flex-col">
            {accessLost ? (
              <Alert variant="info" className="p-4">
                You no longer have access to this conversation.
              </Alert>
            ) : !history && error ? (
              <DataTableErrorState
                message={isClient ? error : "Couldn't load this conversation."}
                onRetry={reload}
              />
            ) : !history ? (
              <p role="status" className="p-4 text-xs text-muted-foreground">
                Loading messages…
              </p>
            ) : (
              <>
                {history.nextCursor && (
                  <Button
                    variant="outline"
                    className="mx-4 mt-3 text-xs"
                    onClick={() => void loadOlder()}
                    disabled={olderLoading}
                  >
                    {olderLoading ? "Loading…" : "Load earlier messages"}
                  </Button>
                )}
                <div
                  ref={logRef}
                  role="log"
                  aria-label={`${conversationLabel} messages`}
                  aria-live="polite"
                  aria-relevant="additions"
                  tabIndex={0}
                  onScroll={onLogScroll}
                  className="min-h-0 flex-1 overflow-y-auto px-7 py-5 focus-visible:outline-none max-[767px]:px-4"
                >
                  {!timeline.length && (
                    <DataTableEmptyState
                      title="No messages yet. Start the conversation below."
                      announce={false}
                      className={isClient ? undefined : "min-h-0 px-0 py-3"}
                    />
                  )}
                  {timeline.map((message, index) => {
                    const deliverableCard = message.deliverable
                    const own = message.sender.id === account.id
                    const previous = timeline[index - 1]
                    const next = timeline[index + 1]
                    const day = formatDate(message.createdAt)
                    const newDay =
                      !previous || formatDate(previous.createdAt) !== day
                    const grouped =
                      !newDay && previous?.sender.id === message.sender.id
                    const groupedWithNext = Boolean(
                      next &&
                      formatDate(next.createdAt) === day &&
                      next.sender.id === message.sender.id,
                    )
                    return (
                      <div key={message.id}>
                        {newDay && (
                          <p className="mt-0 mb-5 text-center text-[11px] text-[color:var(--portal-muted-foreground,#8791a2)]">
                            {day}
                          </p>
                        )}
                        <ConversationMessage
                          messageId={message.id}
                          own={own}
                          name={message.sender.fullName || "Participant"}
                          imageUrl={
                            history.participants
                              ? (history.participants.find(
                                  (participant) =>
                                    participant.id === message.sender.id,
                                )?.imageUrl ?? null)
                              : history.conversation.imageUrl
                          }
                          grouped={grouped}
                          groupedWithNext={groupedWithNext}
                          showSender={Boolean(
                            history.group || history.participants,
                          )}
                          {...messageActions.forMessage(
                            message,
                            message.sender.fullName || "Participant",
                            message.meeting && history.project ? (
                              <ConversationMeetingCard
                                project
                                meeting={message.meeting}
                                conversationId={history.project.id}
                                isManager={Boolean(history.canManageMeetings)}
                                canJoin={history.canSend}
                                canAct={
                                  history.canSend &&
                                  (isClient ||
                                    Boolean(history.canManageMeetings))
                                }
                                saveMeeting={updateProjectMeeting}
                                onSaved={(meeting) => {
                                  updateMessage({ ...message, meeting })
                                  reload()
                                }}
                                onRefresh={reload}
                              />
                            ) : message.attachment && history.project ? (
                              <ProjectAttachmentMessage
                                projectId={history.project.id}
                                messageId={message.id}
                                name={message.attachment.name}
                              />
                            ) : message.paymentReminder && history.project ? (
                              <ProjectBalanceReminder
                                projectId={history.project.id}
                                canPay={Boolean(history.canPayBalance)}
                                onPaymentChanged={reload}
                              />
                            ) : deliverableCard && history.project ? (
                              <ProjectDeliverableMessage
                                message={message}
                                project={history.project}
                                isClient={account.role === "USER"}
                                shareSubmission={
                                  kind === "internal" &&
                                  history.canShareDeliverables &&
                                  deliverableCard.kind === "submission" &&
                                  history.deliverables?.some(
                                    (item) =>
                                      item.id === deliverableCard.id &&
                                      item.workflowFileId ===
                                        deliverableCard.fileId &&
                                      item.canSendToClient,
                                  )
                                    ? { conversationId, onShared: reload }
                                    : undefined
                                }
                              />
                            ) : undefined,
                          )}
                        />
                      </div>
                    )
                  })}
                  {typingIndicator.typing && <TypingBubble />}
                </div>
                {history.canSend ? (
                  <Form
                    aria-label="Send a message"
                    className="shrink-0 border-t border-[color:var(--portal-border,#cbd5e1)] px-5 py-3 max-[767px]:px-3"
                    onSubmit={(event) => {
                      if (messageActions.replyUnavailable)
                        event.preventDefault()
                      else void submit(event)
                    }}
                  >
                    {messageActions.composerPreview}
                    <ConversationComposer
                      inputRef={messageActions.messageInputRef}
                      label={`Message ${name}`}
                      draft={draft}
                      onDraftChange={(value) => {
                        setDraft(value)
                        typingIndicator.updateTyping(value)
                      }}
                      sending={sending}
                      canSend={
                        history.canSend && !messageActions.replyUnavailable
                      }
                      sendError={sendError}
                      tools={
                        history.project ? (
                          <ProjectConversationTools
                            history={history}
                            isClient={account.role === "USER"}
                            internalConversationId={
                              kind === "internal" ? conversationId : undefined
                            }
                            onSubmitted={() => {
                              followLatestRef.current = true
                              reload()
                            }}
                          />
                        ) : undefined
                      }
                    />
                  </Form>
                ) : history.canPayBalance ? (
                  <div className="shrink-0 border-t border-[color:var(--portal-border,#cbd5e1)] px-5 py-3">
                    <ProjectConversationTools
                      history={history}
                      isClient={isClient}
                      onSubmitted={reload}
                    />
                  </div>
                ) : (
                  <p className="m-0 shrink-0 border-t border-[color:var(--portal-border,#cbd5e1)] px-5 py-4 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                    {history.archived
                      ? kind === "project"
                        ? "This project is complete or cancelled. The chat is archived and read-only."
                        : "This chat is archived and read-only."
                      : "Messaging is unavailable for this account."}
                  </p>
                )}
              </>
            )}
          </div>
        </ConversationSurface>
        {kind === "project" && history?.project && history.participants && (
          <ConversationDetailsPanel
            open={contextPanelOpen}
            description={name}
            onClose={() => setContextPanelOpen(false)}
          >
            <Tabs
              defaultValue="conversation"
              className="flex min-h-0 flex-1 flex-col"
            >
              <WorkflowContextPanel
                id={`project-context-${conversationId}`}
                informationView
                workflow={null}
                hasSelectedBooking={false}
                contextLabel="Project context"
                summaryLabel="Project details"
                conversationOverview={
                  <ProjectConversationContext
                    project={history.project}
                    participants={history.participants}
                    accountId={account.id}
                    isClient={account.role === "USER"}
                  />
                }
              />
            </Tabs>
          </ConversationDetailsPanel>
        )}
        {messageActions.confirmation}
      </div>
    </div>
  )
}
