"use client"

import { Form } from "@/components/ui/form"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { Info, UserRound } from "lucide-react"
import { AnimatePresence } from "motion/react"
import { Button } from "@/components/ui/button"
import { DetailList, DetailItem } from "@/components/ui/side-panel"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiError } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { cn } from "@/lib/utils"
import { focusRing } from "@/components/layout/styles"
import {
  useRequestWorkflow,
  type WorkflowControls,
} from "@/features/request-workflow/hooks/use-request-workflow"
import {
  FileSubmissionCard,
  hasConversationWorkflowCard,
  WorkflowEventCard,
} from "@/features/request-workflow/components/workflow-cards"
import {
  WorkflowContextPanel,
  WorkflowDisclosure,
} from "@/features/request-workflow/components/workflow-context-panel"
import { ProjectStaffingDialog } from "@/features/request-workflow/components/project-staffing-dialog"
import {
  AttachmentPreview,
  attachmentAccept,
} from "@/features/request-workflow/components/attachment-preview"
import {
  WorkflowActionDraft,
  type WorkflowDraftAction,
} from "@/features/request-workflow/components/workflow-action-draft"
import { getBooking } from "@/features/bookings/api/bookings-api"
import {
  listServiceSpecialists,
  type ServiceSpecialist,
} from "@/features/services/api/services-api"
import { SpecialistProfileDialog } from "@/features/services/components/specialist-profile-dialog"
import { ClientProfileDialog } from "./client-profile-dialog"
import { humanizeEnum } from "@/lib/format"
import {
  isReturnedByApprover,
  type Workflow,
  type WorkflowEvent,
} from "@/features/request-workflow/model/workflow"
import { Avatar } from "@/components/ui/avatar"
import {
  ConversationSurface,
  ConversationDetailsPanel,
  ConversationHeader,
  ConversationMessage,
  ConversationComposer,
} from "./conversation-ui"
import { ConversationTools } from "./conversation-tools"
import { ConversationToolsSheet } from "./conversation-tools-motion"
import { ConversationBookingWorkflow } from "./conversation-booking-workflow"
import {
  ConversationMeetingCard,
  ScheduleConversationMeeting,
} from "./conversation-meetings"
import {
  getConversation,
  getConversationMessages,
  markConversationRead,
  openConversationEvents,
  editMessage,
  deleteMessage,
  sendMessage,
  visibleConversationBookings,
  type ConversationHistory,
  type RequestMessage,
  type ConversationMeeting,
} from "../api/request-conversations-api"
import {
  mergeMessages,
  readConversationEvents,
} from "../model/conversation-events"
import { useMessageActions } from "../hooks/use-message-actions"
import { useConversationThread } from "../hooks/use-conversation-thread"
import { errorMessage } from "@/lib/error-message"
import {
  DataTableEmptyState,
  DataTableErrorState,
} from "@/components/ui/responsive-data-table"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import { TypingBubble, useTypingIndicator } from "../hooks/use-typing-indicator"

function messageVersion(message: RequestMessage) {
  return message.deletedAt ?? message.editedAt ?? message.createdAt
}

function normalizeSpecialistName(name: string) {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase()
}

const workflowCardOriginTypes = new Set([
  "REQUIREMENT_REQUESTED",
  "CONSULTATION_SCHEDULED",
  "QUOTATION_SENT",
  "PROJECT_ACTIVATED",
])

function workflowCardSender(event: WorkflowEvent, workflow: Workflow) {
  const { entityId } = event
  const quote = workflow.quotations.find(({ id }) => id === entityId)
  if (quote?.createdById)
    return {
      id: quote.createdById,
      fullName: workflow.events.find(
        ({ actor }) => actor?.id === quote.createdById,
      )?.actor?.fullName,
    }

  const origin = workflow.events.find(
    (item) =>
      item.entityId === entityId && workflowCardOriginTypes.has(item.type),
  )
  return origin ? origin.actor : event.actor
}

const workflowPositions: Record<Workflow["state"], number> = {
  PENDING_REVIEW: 0,
  CONSULTATION: 0,
  QUOTATION_PENDING: 1,
  REVISION_REQUESTED: 1,
  CLIENT_APPROVAL: 2,
  DECLINED: 2,
  AGREEMENT_PAYMENT_PENDING: 3,
  READY_FOR_ACTIVATION: 4,
  ACTIVE_PROJECT: 5,
  CANCELLED: 0,
  ON_HOLD: 0,
}

function bookingProgress(
  state: Workflow["state"],
  previous: Workflow["state"] | null,
) {
  const effective = state === "ON_HOLD" && previous ? previous : state
  return Math.min(100, Math.max(8, workflowPositions[effective] * 20))
}

type RequestConversationProps = {
  requestId: string
  clientName?: string
  requestTitle?: string
  listHref?: string
  onConversationStatus?: (status: "ACTIVE" | "ARCHIVED") => void
  onLatestMessage?: (requestId: string, message: RequestMessage) => void
  onConversationRead?: (
    requestId: string,
    unreadCount: number,
    conversationUnreadCount: number,
  ) => void
}

type SpecialistProfileTarget = {
  serviceId: string
  specialist: ServiceSpecialist
}

type SpecialistProfileResolution = {
  key: string
  target: SpecialistProfileTarget | null
}

export function RequestConversation(props: RequestConversationProps) {
  return <ConversationPanel key={props.requestId} {...props} />
}

function ConversationPanel({
  requestId,
  clientName,
  requestTitle,
  onConversationStatus,
  onLatestMessage,
  onConversationRead,
  listHref = "/messages",
}: RequestConversationProps) {
  const { formatDate } = useDatePreferences()
  const account = usePortalAccount()
  const inputId = useId()
  const [contextPanelOpen, setContextPanelOpen] = useState(false)
  const [informationTab, setInformationTab] = useState("conversation")
  const [activeWorkflowDraft, setActiveWorkflowDraft] =
    useState<WorkflowDraftAction | null>(null)
  const [schedulingMeeting, setSchedulingMeeting] = useState(false)
  const [projectSetup, setProjectSetup] = useState<{
    requestId: string
    mode: "activation" | "staffing"
  } | null>(null)
  const [specialistProfileOpenFor, setSpecialistProfileOpenFor] = useState<
    string | null
  >(null)
  const [clientProfileOpenFor, setClientProfileOpenFor] = useState<
    string | null
  >(null)
  const [specialistProfileResolution, setSpecialistProfileResolution] =
    useState<SpecialistProfileResolution | null>(null)
  const accessRevoked = useRef(false)
  const [selectedBookingOverride, setSelectedBookingId] = useState<
    string | null
  >(null)
  const [bookingControls, setBookingControls] = useState<
    Record<string, WorkflowControls>
  >({})
  const [workflowRevision, setWorkflowRevision] = useState(0)
  const sheetContainer = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const filePickerBookingId = useRef<string | null>(null)
  const [attachmentDraft, setAttachmentDraft] = useState<{
    file: File
    bookingId: string
  } | null>(null)
  const isClient = account.role === "USER"
  const isStaff = account.role === "STAFF"
  const isParticipant = isClient || isStaff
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
  } = useConversationThread<ConversationHistory>({
    loadOlderPage: (cursor, signal) =>
      getConversation(requestId, cursor, signal),
    draftKey: `${account.id}:request:${requestId}`,
    send: (body, idempotencyKey, thread, replyToId) =>
      sendMessage(
        thread.conversation?.id ?? requestId,
        body,
        idempotencyKey,
        replyToId,
      ),
    readConversationId: (thread) =>
      isParticipant && thread.conversation ? thread.conversation.id : null,
    markRead: markConversationRead,
    onConversationRead,
    onSent: (message, thread) =>
      onLatestMessage?.(thread.conversation?.id ?? requestId, message),
    onAccessLost: (message) => revokeWorkflow(message),
  })
  const messageActions = useMessageActions({
    accountId: account.id,
    canSend: isParticipant && Boolean(history?.canSend),
    history,
    replyTargetId,
    setReplyTargetId,
    sending,
    olderLoading,
    loadOlder,
    logRef,
    followLatestRef,
    changeMessage: (id, body) =>
      body === null
        ? deleteMessage(requestId, id)
        : editMessage(requestId, id, body),
    onChanged: applyMessageUpdate,
    reload,
  })
  const { messageInputRef, replyUnavailable } = messageActions
  const conversationStatus = history?.conversation?.status
  const archived = conversationStatus === "ARCHIVED"
  useEffect(() => {
    if (conversationStatus) onConversationStatus?.(conversationStatus)
  }, [conversationStatus, onConversationStatus])
  const historyRef = useRef(history)
  useLayoutEffect(() => {
    historyRef.current = history
  }, [history])
  const typingIndicator = useTypingIndicator(
    "request",
    requestId,
    Boolean(history?.canSend && history.conversation),
  )
  const { showTyping } = typingIndicator
  const allBookings = history?.conversation?.bookings ?? []
  const showInformation = contextPanelOpen && Boolean(history?.conversation)
  const conversationBookings = visibleConversationBookings(allBookings)
  const bookingIds = conversationBookings.map((booking) => booking.id)
  const currentBookingIds = new Set(bookingIds)
  const timelineBookingIds = new Set(allBookings.map((booking) => booking.id))
  const selectedBookingId =
    (selectedBookingOverride && bookingIds.includes(selectedBookingOverride)
      ? selectedBookingOverride
      : null) ??
    (history?.selectedBookingId &&
    bookingIds.includes(history.selectedBookingId)
      ? history.selectedBookingId
      : null) ??
    bookingIds[0] ??
    null
  const controls = useRequestWorkflow(selectedBookingId)
  const { refresh: refreshWorkflow, revoke: revokeWorkflow } = controls
  const workflow =
    controls.workflow?.request.id === selectedBookingId
      ? controls.workflow
      : null
  const refreshWorkflowRef = useRef(refreshWorkflow)
  useEffect(() => {
    refreshWorkflowRef.current = refreshWorkflow
  }, [refreshWorkflow])

  const updateBookingControls = useCallback(
    (id: string, next: WorkflowControls) => {
      setBookingControls((previous) =>
        previous[id] === next ? previous : { ...previous, [id]: next },
      )
    },
    [],
  )
  const currentBookingControls = Object.fromEntries(
    Object.entries(bookingControls).filter(([id]) =>
      timelineBookingIds.has(id),
    ),
  )
  if (workflow) {
    const cached = currentBookingControls[workflow.request.id]?.workflow
    if (!cached || workflow.version >= cached.version)
      currentBookingControls[workflow.request.id] = controls
  }
  const clientProfile = history?.conversation?.client
  const clientProfileKey = clientProfile
    ? `${requestId}:${clientProfile.id}`
    : null
  const conversationDepartmentId = history?.conversation?.department.id
  const conversationHeadId = history?.conversation?.head?.id
  const conversationHeadName = history?.conversation?.head?.fullName?.trim()
  const conversationSpecialistId = history?.conversation?.head?.specialistId
  const specialistProfileKey =
    isClient &&
    conversationDepartmentId &&
    conversationHeadId &&
    (conversationSpecialistId || conversationHeadName)
      ? JSON.stringify([
          requestId,
          conversationDepartmentId,
          conversationHeadId,
          conversationSpecialistId,
          normalizeSpecialistName(conversationHeadName || ""),
        ])
      : null
  const specialistProfileTarget =
    specialistProfileResolution?.key === specialistProfileKey
      ? specialistProfileResolution.target
      : null
  const specialistProfileLoading = Boolean(
    specialistProfileKey &&
    specialistProfileResolution?.key !== specialistProfileKey,
  )

  const historyLoaded = history !== null
  useLayoutEffect(() => {
    const input = messageInputRef.current
    if (!input) return
    input.style.height = "auto"
    input.style.height = `${Math.min(input.scrollHeight, 128)}px`
    // A kept draft is already filled in when the composer first appears.
  }, [draft, historyLoaded, messageInputRef])

  useEffect(() => {
    if (
      !isClient ||
      !conversationDepartmentId ||
      !conversationHeadId ||
      (!conversationSpecialistId && !conversationHeadName) ||
      !specialistProfileKey
    )
      return

    const departmentId = conversationDepartmentId
    const headName = conversationHeadName || ""
    const profileKey = specialistProfileKey
    let active = true
    async function resolveSpecialistProfile() {
      try {
        if (!selectedBookingId) return
        const booking = await getBooking(selectedBookingId)
        const specialists = await listServiceSpecialists(booking.service.id)
        const matches = specialists.filter(
          (specialist) =>
            specialist.department?.id === departmentId &&
            (conversationSpecialistId !== undefined
              ? specialist.id === conversationSpecialistId
              : normalizeSpecialistName(specialist.fullName) ===
                normalizeSpecialistName(headName)),
        )
        if (active) {
          setSpecialistProfileOpenFor(null)
          setSpecialistProfileResolution({
            key: profileKey,
            target:
              matches.length === 1
                ? { serviceId: booking.service.id, specialist: matches[0] }
                : null,
          })
        }
      } catch {
        if (active) {
          setSpecialistProfileOpenFor(null)
          setSpecialistProfileResolution({
            key: profileKey,
            target: null,
          })
        }
      }
    }
    void resolveSpecialistProfile()
    return () => {
      active = false
    }
  }, [
    conversationDepartmentId,
    conversationHeadId,
    conversationHeadName,
    conversationSpecialistId,
    isClient,
    selectedBookingId,
    specialistProfileKey,
  ])

  useEffect(() => {
    if (accessRevoked.current) return
    const controller = new AbortController()
    let loading = false
    let queued = false
    // Before a department accepts, there is no live stream to connect to yet.
    let waiting = false
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let wakeRetry: (() => void) | undefined
    function revoke(message: string) {
      accessRevoked.current = true
      setHistory(null)
      discardDraft()
      setError(message)
      revokeWorkflow(message)
      controller.abort()
    }
    async function refresh() {
      if (controller.signal.aborted) return
      if (loading) {
        queued = true
        return
      }
      loading = true
      try {
        const cached = historyRef.current
        const result = await getConversation(
          requestId,
          undefined,
          controller.signal,
        )
        if (controller.signal.aborted) return
        waiting = !result.conversation
        const incomingIds = new Set(result.messages.map((row) => row.id))
        const overlappingHistory = cached?.messages.some((row) =>
          incomingIds.has(row.id),
        )
          ? cached
          : null
        const olderMessages =
          overlappingHistory && result.nextCursor
            ? overlappingHistory.messages.filter(
                (row) => !incomingIds.has(row.id),
              )
            : []
        const refreshed = [...result.messages]
        if (
          result.messageHistoryVersion !== undefined &&
          result.messageHistoryVersion === cached?.messageHistoryVersion
        ) {
          refreshed.push(...olderMessages)
        } else {
          for (let start = 0; start < olderMessages.length; start += 50) {
            refreshed.push(
              ...(await getConversationMessages(
                requestId,
                olderMessages.slice(start, start + 50).map((row) => row.id),
                controller.signal,
              )),
            )
          }
        }
        if (controller.signal.aborted) return
        const checkedIds = new Set(cached?.messages.map((row) => row.id))
        const refreshedById = new Map(refreshed.map((row) => [row.id, row]))
        setHistory((previous) => {
          const retained = (previous?.messages ?? []).filter((row) => {
            const updated = refreshedById.get(row.id)
            // Keep local writes or history pages that arrived during this request.
            return updated
              ? messageVersion(row) > messageVersion(updated)
              : Boolean(result.conversation) && !checkedIds.has(row.id)
          })
          const messages = mergeMessages(refreshed, retained)
          const oldest = messages[0]
          let hasOlder = Boolean(result.nextCursor)
          if (oldest && hasOlder) {
            if (previous?.messages[0]?.id === oldest.id)
              hasOlder = Boolean(previous.nextCursor)
            else if (overlappingHistory && olderMessages.length)
              hasOlder = Boolean(overlappingHistory.nextCursor)
          }
          return {
            ...result,
            messages,
            nextCursor: hasOlder ? (oldest?.id ?? null) : null,
          }
        })
        setError("")
        const latest = result.messages.at(-1)
        if (latest)
          onLatestMessage?.(result.conversation?.id ?? requestId, latest)
      } catch (reason) {
        if (controller.signal.aborted) return
        const message = errorMessage(reason, "Couldn't load messages.")
        if (
          reason instanceof ApiError &&
          [401, 403, 404].includes(reason.status)
        )
          revoke(message)
        else setError(message)
      } finally {
        loading = false
        if (queued) {
          queued = false
          void refresh()
        }
      }
    }
    async function connect() {
      let attempts = 0
      while (!controller.signal.aborted) {
        try {
          const response = await openConversationEvents(
            requestId,
            controller.signal,
          )
          if (
            !response.body ||
            !response.headers.get("content-type")?.includes("text/event-stream")
          )
            throw new Error("Live messaging could not connect.")
          await readConversationEvents(response.body, (event) => {
            if (controller.signal.aborted) return
            if (event === "connected") {
              attempts = 0
            }
            if (event === "messages-changed") {
              void refresh()
              void refreshWorkflowRef.current(controller.signal)
              setWorkflowRevision((value) => value + 1)
            }
            if (event === "typing") showTyping()
            if (event === "access-revoked")
              revoke("You no longer have access to this conversation.")
          })
        } catch (reason) {
          if (controller.signal.aborted) return
          if (
            reason instanceof ApiError &&
            [401, 403, 404].includes(reason.status) &&
            !(waiting && reason.status === 404)
          ) {
            revoke(reason.message)
            return
          }
        }
        if (controller.signal.aborted) return
        await new Promise<void>((resolve) => {
          wakeRetry = resolve
          retryTimer = setTimeout(
            resolve,
            Math.min(1000 * 2 ** attempts++, 15_000),
          )
        })
      }
    }
    void refresh().then(connect)
    // Fallback for missed live events; skips while a refresh is in flight.
    const stopFallback = watchVisibleRefresh(() => {
      if (!loading) void refresh()
    })
    return () => {
      controller.abort()
      clearTimeout(retryTimer)
      wakeRetry?.()
      stopFallback()
    }
  }, [
    requestId,
    revision,
    discardDraft,
    onLatestMessage,
    revokeWorkflow,
    setHistory,
    setError,
    showTyping,
  ])

  useEffect(() => {
    if (followLatestRef.current && logRef.current)
      logRef.current.scrollTop = logRef.current.scrollHeight
  }, [
    history?.messages,
    history?.meetings,
    replyTargetId,
    bookingControls,
    // The open booking's own cards load last.
    workflow,
    followLatestRef,
    logRef,
  ])

  const openedWorkflowAnchor = useRef("")
  useEffect(() => {
    const anchor = window.location.hash.slice(1)
    if (
      !/^workflow-[A-Za-z0-9_-]{1,80}$/.test(anchor) ||
      openedWorkflowAnchor.current === anchor
    )
      return
    const log = logRef.current
    const target = log?.querySelectorAll(
      `[data-workflow-payment="${anchor.slice("workflow-".length)}"]`,
    )
    const card = target?.[target.length - 1]
    if (!log || !card) return
    openedWorkflowAnchor.current = anchor
    followLatestRef.current = false
    log.scrollTop +=
      card.getBoundingClientRect().top - log.getBoundingClientRect().top - 16
  }, [
    history?.messages,
    history?.meetings,
    bookingControls,
    workflow,
    followLatestRef,
    logRef,
  ])

  const participantName =
    account.role === "USER"
      ? history?.conversation?.head?.fullName ||
        history?.conversation?.department.name ||
        "Department head"
      : history?.conversation?.client?.fullName || clientName || "Client"
  const conversationParticipantImageUrl = isClient
    ? history?.conversation?.head?.imageUrl
    : history?.conversation?.client?.imageUrl

  function cardSender(id: string | null | undefined, name?: string | null) {
    const peer = isClient
      ? history?.conversation?.head
      : history?.conversation?.client
    return {
      own: id === account.id,
      name:
        id && peer?.id === id
          ? participantName
          : name || (id ? "Participant" : "System"),
      imageUrl: id && peer?.id === id ? peer.imageUrl : undefined,
    }
  }

  const timeline = [
    ...(history?.meetings ?? []).map((meeting) => ({
      kind: "meeting" as const,
      id: meeting.id,
      createdAt: meeting.createdAt,
      meeting,
    })),
    ...(history?.messages.map((message) => ({
      kind: "message" as const,
      id: message.id,
      createdAt: message.createdAt,
      message,
    })) || []),
    ...Object.values(currentBookingControls).flatMap((bookingControl) => {
      const bookingWorkflow = bookingControl.workflow
      if (!bookingWorkflow) return []
      const latestQuotation = bookingWorkflow.quotations.at(-1)
      // A quotation the approver is reviewing or returned has no client event.
      const pendingReview =
        bookingWorkflow.permissions.manage &&
        latestQuotation &&
        (latestQuotation.status === "PENDING_INTERNAL" ||
          isReturnedByApprover(bookingWorkflow, latestQuotation))
          ? bookingWorkflow.internal?.events
              .filter(
                (event) =>
                  ["QUOTATION_INTERNAL_REVIEW", "QUOTATION_RETURNED"].includes(
                    event.type,
                  ) && event.entityId === latestQuotation.id,
              )
              .at(-1)
          : undefined
      const cardWorkflow = pendingReview
        ? {
            ...bookingWorkflow,
            events: [...bookingWorkflow.events, pendingReview],
          }
        : bookingWorkflow
      return cardWorkflow.events
        .filter((event) => hasConversationWorkflowCard(event, cardWorkflow))
        .map((event) => ({
          kind: "event" as const,
          id: event.id,
          createdAt: event.createdAt,
          event,
          workflow: cardWorkflow,
          controls: bookingControl,
        }))
    }),
  ].sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.id.localeCompare(right.id),
  )

  function resolveTimelineAttachedFile(
    entry: (typeof timeline)[number] | undefined,
  ) {
    if (!entry || entry.kind !== "event") return null
    const { event, workflow: eventWorkflow } = entry
    if (
      event.type === "WORKFLOW_CANCELLED" ||
      event.type === "APPROVAL_CONFIRMED" ||
      !event.entityId
    )
      return null
    const latest =
      eventWorkflow.events
        .filter((item) => item.entityId === event.entityId)
        .at(-1)?.id === event.id
    if (!latest) return null
    if (eventWorkflow.requirements.some((item) => item.id === event.entityId))
      return null
    return (
      eventWorkflow.files.find((item) => item.id === event.entityId) ?? null
    )
  }

  function timelineEntrySenderId(
    entry: (typeof timeline)[number] | undefined,
  ): string | null {
    if (!entry) return null
    if (entry.kind === "message") return entry.message.sender.id
    return resolveTimelineAttachedFile(entry)?.uploaderId ?? null
  }
  const canAttach = Boolean(
    workflow &&
    !["PENDING_REVIEW", "ON_HOLD", "DECLINED", "CANCELLED"].includes(
      workflow.state,
    ),
  )
  const attachmentBooking =
    attachmentDraft &&
    allBookings.find((booking) => booking.id === attachmentDraft.bookingId)
  const canSendAttachment =
    canAttach && workflow?.request.id === attachmentDraft?.bookingId

  function openProjectSetup(mode: "activation" | "staffing") {
    if (!workflow) return
    setSchedulingMeeting(false)
    setActiveWorkflowDraft(null)
    setProjectSetup({ requestId: workflow.request.id, mode })
  }

  function applyMessageUpdate(message: RequestMessage) {
    setHistory((previous) =>
      previous
        ? {
            ...previous,
            messages: previous.messages.map((item) =>
              item.id === message.id ? message : item,
            ),
          }
        : previous,
    )
    if (history?.messages.at(-1)?.id === message.id)
      onLatestMessage?.(requestId, message)
  }

  function applyMeetingUpdate(meeting: ConversationMeeting) {
    followLatestRef.current = true
    setHistory((previous) =>
      previous
        ? {
            ...previous,
            meetings: [
              ...(previous.meetings ?? []).filter(
                (item) => item.id !== meeting.id,
              ),
              meeting,
            ],
          }
        : previous,
    )
    setWorkflowRevision((value) => value + 1)
    void refreshWorkflow()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {allBookings
        .filter(({ id }) => id !== selectedBookingId)
        .map(({ id, updatedAt }) => {
          const live = currentBookingIds.has(id)
          return (
            <ConversationBookingWorkflow
              key={id}
              bookingId={id}
              live={live}
              refreshKey={live ? workflowRevision : updatedAt}
              onChange={updateBookingControls}
            />
          )
        })}
      <Tabs
        value={informationTab}
        onValueChange={setInformationTab}
        className="flex min-h-0 min-w-0 flex-1"
      >
        <ConversationSurface
          label="Request conversation"
          className="m-0 max-[767px]:m-0"
        >
          <ConversationHeader
            listHref={listHref}
            archived={archived}
            name={participantName}
            imageUrl={
              isClient
                ? history?.conversation?.head?.imageUrl
                : history?.conversation?.client?.imageUrl
            }
            subtitle={
              !isClient && (
                <>
                  {history?.conversation
                    ? `${history.conversation.department.name} · ${conversationBookings.length} ${conversationBookings.length === 1 ? "booking" : "bookings"}`
                    : requestTitle || "Service conversation"}
                </>
              )
            }
            actions={
              isParticipant && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {isClient && (
                    <button
                      type="button"
                      aria-label={
                        specialistProfileLoading
                          ? "Loading specialist profile"
                          : specialistProfileTarget
                            ? `View ${specialistProfileTarget.specialist.fullName}'s profile`
                            : "Specialist profile unavailable"
                      }
                      className={cn(
                        "grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 text-[color:var(--portal-selected-text,#294a9b)] transition-colors duration-150 hover:bg-[var(--portal-hover,#f1f1ee)] disabled:cursor-not-allowed disabled:opacity-40",
                        focusRing,
                      )}
                      disabled={
                        !specialistProfileTarget || specialistProfileLoading
                      }
                      onClick={() =>
                        specialistProfileKey &&
                        setSpecialistProfileOpenFor(specialistProfileKey)
                      }
                    >
                      <UserRound size={16} aria-hidden="true" />
                    </button>
                  )}
                  {isStaff && clientProfile && clientProfileKey && (
                    <button
                      type="button"
                      aria-label={`View ${clientProfile.fullName || "client"}'s profile`}
                      className={cn(
                        "grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 text-[color:var(--portal-selected-text,#294a9b)] transition-colors duration-150 hover:bg-[var(--portal-hover,#f1f1ee)]",
                        focusRing,
                      )}
                      onClick={() => setClientProfileOpenFor(clientProfileKey)}
                    >
                      <UserRound size={16} aria-hidden="true" />
                    </button>
                  )}
                  {history?.conversation && (
                    <button
                      type="button"
                      aria-label={
                        showInformation
                          ? "Show messages"
                          : "Show conversation information"
                      }
                      aria-expanded={showInformation}
                      aria-controls={`request-context-${requestId}`}
                      className={cn(
                        "grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 transition-colors duration-150",
                        showInformation
                          ? "text-[color:var(--portal-selected-text,#294a9b)] hover:text-[color:var(--portal-selected-text,#203f8c)]"
                          : "text-[color:var(--portal-muted-foreground,#7c8ba5)] hover:text-[color:var(--portal-selected-text,#294a9b)]",
                        "focus-visible:outline-none focus-visible:drop-shadow-[0_0_2px_currentColor] focus-visible:[&>svg]:scale-110",
                      )}
                      onClick={() => setContextPanelOpen(!contextPanelOpen)}
                    >
                      <Info size={17} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )
            }
          />
          <div className="flex min-h-0 flex-1 flex-col">
            {!history && error && isClient ? (
              <DataTableErrorState message={error} onRetry={reload} />
            ) : !history ? (
              <p className="p-4 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                {error
                  ? "Refresh to try loading this conversation again."
                  : "Loading messages…"}
              </p>
            ) : !history.conversation && isClient ? (
              <DataTableEmptyState
                title="Messaging opens when a department head accepts your request."
                description="You can return to this page to read and send messages."
              />
            ) : !history.conversation ? (
              <p className="p-4 text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)]">
                Messaging opens when a department head accepts your request. You
                can return to this page to read and send messages.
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
                  aria-label="Conversation messages"
                  aria-live="polite"
                  aria-relevant="additions"
                  tabIndex={0}
                  onScroll={onLogScroll}
                  className="min-h-0 flex-1 overflow-y-auto px-7 py-5 focus-visible:outline-none max-[767px]:px-4"
                >
                  {!timeline.length && isClient ? (
                    <DataTableEmptyState
                      title="No messages yet. Start the conversation below."
                      announce={false}
                    />
                  ) : (
                    !timeline.length && (
                      <p className="my-3 text-center text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                        No messages yet. Start the conversation below.
                      </p>
                    )
                  )}
                  {timeline.map((entry, index) => {
                    const date = new Date(entry.createdAt)
                    const previousEntry = timeline[index - 1]
                    const nextEntry = timeline[index + 1]
                    const newDay =
                      !previousEntry ||
                      formatDate(date) !== formatDate(previousEntry.createdAt)
                    const daySeparator = newDay ? (
                      <p className="mt-3 mb-5 text-center text-[11px] text-[color:var(--portal-muted-foreground,#8791a2)]">
                        {formatDate(date)}
                      </p>
                    ) : null
                    if (entry.kind === "meeting")
                      return (
                        <div
                          key={`meeting-${entry.id}`}
                          id={`meeting-${entry.id}`}
                        >
                          {daySeparator}
                          <ConversationMessage
                            messageId={`meeting-${entry.id}`}
                            {...cardSender(entry.meeting.senderId)}
                            createdAt={entry.createdAt}
                            grouped={false}
                            groupedWithNext={false}
                            cardClassName="w-[390px]"
                          >
                            <ConversationMeetingCard
                              meeting={entry.meeting}
                              conversationId={
                                history.conversation?.id ?? requestId
                              }
                              isManager={
                                isStaff &&
                                history.conversation?.head?.id === account.id
                              }
                              canAct={history.canSend}
                              onSaved={applyMeetingUpdate}
                              onRefresh={reload}
                            />
                          </ConversationMessage>
                        </div>
                      )
                    if (entry.kind === "event") {
                      const eventWorkflow = entry.workflow
                      const eventId =
                        entry.event.entityId &&
                        eventWorkflow.events
                          .filter(
                            (item) => item.entityId === entry.event.entityId,
                          )
                          .at(-1)?.id === entry.event.id
                          ? `workflow-${entry.event.entityId}`
                          : undefined
                      const attachedFile = resolveTimelineAttachedFile(entry)
                      if (attachedFile) {
                        const own = attachedFile.uploaderId === account.id
                        const previousSenderId =
                          timelineEntrySenderId(previousEntry)
                        const nextSenderId = timelineEntrySenderId(nextEntry)
                        const grouped =
                          !newDay &&
                          previousSenderId === attachedFile.uploaderId
                        const groupedWithNext = Boolean(
                          nextEntry &&
                          nextSenderId === attachedFile.uploaderId &&
                          formatDate(date) === formatDate(nextEntry.createdAt),
                        )
                        const senderIsClient =
                          attachedFile.uploaderId ===
                          history.conversation?.client?.id
                        const senderIsHead =
                          attachedFile.uploaderId ===
                          history.conversation?.head?.id
                        const senderName = senderIsClient
                          ? history.conversation?.client?.fullName ||
                            clientName ||
                            "Client"
                          : senderIsHead
                            ? history.conversation?.head?.fullName ||
                              history.conversation?.department.name ||
                              "Department head"
                            : entry.event.actor?.fullName || participantName
                        const senderImageUrl = senderIsClient
                          ? history.conversation?.client?.imageUrl
                          : senderIsHead
                            ? history.conversation?.head?.imageUrl
                            : !own
                              ? conversationParticipantImageUrl
                              : account.imageUrl
                        const isMedia =
                          attachedFile.mimeType.startsWith("image/") ||
                          attachedFile.mimeType.startsWith("video/")
                        return (
                          <div
                            id={eventId}
                            key={`event-${entry.id}`}
                            data-booking-event={eventWorkflow.request.id}
                            className="scroll-mt-4"
                          >
                            {daySeparator}
                            <ConversationMessage
                              messageId={`file-${attachedFile.id}`}
                              own={own}
                              name={senderName}
                              imageUrl={senderImageUrl}
                              createdAt={entry.createdAt}
                              grouped={grouped}
                              groupedWithNext={groupedWithNext}
                            >
                              <FileSubmissionCard
                                file={attachedFile}
                                requestId={eventWorkflow.request.id}
                                booking={eventWorkflow.request}
                                className={
                                  isMedia
                                    ? "max-w-[min(72vw,22rem)]"
                                    : "w-[min(72vw,22rem)] max-w-full"
                                }
                              />
                            </ConversationMessage>
                          </div>
                        )
                      }
                      const card = (
                        <WorkflowEventCard
                          onPrepareQuotation={() => {
                            setSchedulingMeeting(false)
                            setSelectedBookingId(eventWorkflow.request.id)
                            setActiveWorkflowDraft("quotation")
                          }}
                          event={entry.event}
                          workflow={eventWorkflow}
                          readOnly={
                            !currentBookingIds.has(eventWorkflow.request.id)
                          }
                          controls={entry.controls}
                        />
                      )
                      const payment = eventWorkflow.payment
                      const isPaymentRequest =
                        payment?.mandatory &&
                        payment.status !== "VERIFIED" &&
                        (entry.event.entityId === payment.id ||
                          entry.event.entityId === eventWorkflow.agreement?.id)
                      // The payment request comes from the department, even
                      // when the client's quotation acceptance created it.
                      const sender = isPaymentRequest
                        ? (history.conversation?.head ?? {
                            id: eventWorkflow.permissions.manage
                              ? account.id
                              : null,
                            fullName: "Department head",
                          })
                        : workflowCardSender(entry.event, eventWorkflow)
                      const cardWidth = eventWorkflow.consultations.some(
                        ({ id }) => id === entry.event.entityId,
                      )
                        ? "w-[520px]"
                        : eventWorkflow.requirements.some(
                              ({ id }) => id === entry.event.entityId,
                            )
                          ? "w-[390px]"
                          : "w-[400px]"
                      return (
                        <div
                          id={eventId}
                          key={`event-${entry.id}`}
                          data-booking-event={eventWorkflow.request.id}
                          className="scroll-mt-4"
                        >
                          {daySeparator}
                          {entry.event.type === "WORKFLOW_CANCELLED" ? (
                            card
                          ) : (
                            <ConversationMessage
                              messageId={`event-${entry.id}`}
                              {...cardSender(sender?.id, sender?.fullName)}
                              createdAt={entry.createdAt}
                              grouped={false}
                              groupedWithNext={false}
                              cardClassName={cardWidth}
                            >
                              {card}
                            </ConversationMessage>
                          )}
                        </div>
                      )
                    }
                    const message = entry.message
                    const own = message.sender.id === account.id
                    const previousSenderId =
                      timelineEntrySenderId(previousEntry)
                    const nextSenderId = timelineEntrySenderId(nextEntry)
                    const grouped =
                      !newDay && previousSenderId === message.sender.id
                    const groupedWithNext = Boolean(
                      nextEntry &&
                      formatDate(date) === formatDate(nextEntry.createdAt) &&
                      nextSenderId === message.sender.id,
                    )
                    return (
                      <div key={message.id}>
                        {daySeparator}
                        <ConversationMessage
                          messageId={message.id}
                          own={own}
                          name={message.sender.fullName || participantName}
                          imageUrl={conversationParticipantImageUrl}
                          grouped={grouped}
                          groupedWithNext={groupedWithNext}
                          {...messageActions.forMessage(
                            message,
                            message.sender.fullName || participantName,
                          )}
                        />
                      </div>
                    )
                  })}
                  {typingIndicator.typing && <TypingBubble />}
                </div>
                <div ref={sheetContainer} className="relative shrink-0">
                  <AnimatePresence>
                    {workflow &&
                      projectSetup?.mode === "activation" &&
                      projectSetup.requestId === workflow.request.id &&
                      workflow.permissions.manage &&
                      workflow.internal &&
                      workflow.approval && (
                        <ConversationToolsSheet className="absolute right-5 bottom-full left-5 z-10 max-w-[560px] after:pointer-events-none after:absolute after:bottom-[3px] after:left-[14px] after:size-2.5 after:rotate-45 after:border-r after:border-b after:border-[color:var(--portal-border,#d8e1ef)] after:bg-[var(--portal-elevated,white)] max-[767px]:right-3 max-[767px]:left-3">
                          <ProjectStaffingDialog
                            key={projectSetup.requestId}
                            workflow={workflow}
                            controls={controls}
                            mode="activation"
                            sheet
                            onClose={() => setProjectSetup(null)}
                            onReturnFocus={() =>
                              messageInputRef.current?.focus()
                            }
                          />
                        </ConversationToolsSheet>
                      )}
                  </AnimatePresence>
                  <AnimatePresence>
                    {schedulingMeeting &&
                      history.canSend &&
                      history.conversation &&
                      isStaff &&
                      history.conversation.head?.id === account.id && (
                        <ConversationToolsSheet className="absolute right-5 bottom-full left-5 z-10 max-w-[560px] after:pointer-events-none after:absolute after:bottom-[3px] after:left-[14px] after:size-2.5 after:rotate-45 after:border-r after:border-b after:border-[color:var(--portal-border,#d8e1ef)] after:bg-[var(--portal-elevated,white)] max-[767px]:right-3 max-[767px]:left-3">
                          <ScheduleConversationMeeting
                            conversationId={history.conversation.id}
                            bookings={conversationBookings}
                            onClose={() => setSchedulingMeeting(false)}
                            onSaved={applyMeetingUpdate}
                          />
                        </ConversationToolsSheet>
                      )}
                  </AnimatePresence>
                  <AnimatePresence>
                    {workflow && activeWorkflowDraft && (
                      <ConversationToolsSheet
                        className={cn(
                          "absolute right-0 bottom-full left-0 z-10",
                          (activeWorkflowDraft === "request-information" ||
                            activeWorkflowDraft === "quotation") &&
                            "right-5 left-5 after:pointer-events-none after:absolute after:bottom-[3px] after:left-[14px] after:size-2.5 after:rotate-45 after:border-r after:border-b after:border-[color:var(--portal-border,#d8e1ef)] after:bg-[var(--portal-elevated,white)] max-[767px]:right-3 max-[767px]:left-3",
                          activeWorkflowDraft === "request-information" &&
                            "max-w-[400px]",
                          activeWorkflowDraft === "quotation" &&
                            "max-w-[560px]",
                        )}
                      >
                        <WorkflowActionDraft
                          key={`${workflow.request.id}:${activeWorkflowDraft}`}
                          action={activeWorkflowDraft}
                          workflow={workflow}
                          controls={controls}
                          onClose={() => setActiveWorkflowDraft(null)}
                        />
                      </ConversationToolsSheet>
                    )}
                  </AnimatePresence>
                  {!history.canSend && (
                    <div className="mx-4 my-3 flex flex-wrap items-center justify-between gap-2">
                      <p
                        role="status"
                        className="m-0 min-w-0 flex-1 basis-48 text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)]"
                      >
                        {archived
                          ? "This chat is closed because there are no active bookings. You can still view the conversation history."
                          : "Messaging is paused while this conversation has no active department head. Your message history is still available."}
                      </p>
                    </div>
                  )}
                  {history.canSend && (
                    <Form
                      aria-label="Send a message"
                      onSubmit={(event) => {
                        if (replyUnavailable) event.preventDefault()
                        else void submit(event)
                      }}
                      className="border-t border-[color:var(--portal-border,#cbd5e1)] px-5 py-3 max-[767px]:px-3"
                    >
                      {attachmentDraft && (
                        <div className="mb-3 space-y-2">
                          <AttachmentPreview
                            file={attachmentDraft.file}
                            disabled={controls.busy}
                            onRemove={() => {
                              setAttachmentDraft(null)
                              if (fileInput.current)
                                fileInput.current.value = ""
                            }}
                          />
                          {attachmentBooking && (
                            <p className="m-0 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                              For {attachmentBooking.serviceName} (
                              {attachmentBooking.referenceNumber ||
                                attachmentBooking.id}
                              ).
                              {!currentBookingIds.has(attachmentDraft.bookingId)
                                ? " This booking has ended."
                                : selectedBookingId !==
                                    attachmentDraft.bookingId &&
                                  " Select this booking to send the file."}
                            </p>
                          )}
                          {!attachmentBooking && (
                            <p className="m-0 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                              The booking for this file is no longer available.
                            </p>
                          )}
                          <Button
                            type="button"
                            variant="brand"
                            className="ml-auto flex text-xs"
                            disabled={
                              controls.busy ||
                              !history.canSend ||
                              !canSendAttachment
                            }
                            onClick={async () => {
                              if (
                                canSendAttachment &&
                                (await controls.attach(attachmentDraft.file))
                              ) {
                                setAttachmentDraft((current) =>
                                  current === attachmentDraft ? null : current,
                                )
                                if (fileInput.current)
                                  fileInput.current.value = ""
                              }
                            }}
                          >
                            {controls.busy ? "Sending file…" : "Send file"}
                          </Button>
                        </div>
                      )}
                      {messageActions.composerPreview}
                      <ConversationComposer
                        id={inputId}
                        inputRef={messageInputRef}
                        draft={draft}
                        onDraftChange={(value) => {
                          setDraft(value)
                          typingIndicator.updateTyping(value)
                        }}
                        sending={sending}
                        canSend={history.canSend && !replyUnavailable}
                        sendError={sendError}
                        hint={workflow ? "Attachments up to 5 MB" : undefined}
                        tools={
                          <>
                            <input
                              ref={fileInput}
                              type="file"
                              accept={attachmentAccept}
                              className="sr-only"
                              aria-label="Attach a file"
                              disabled={
                                controls.busy || !history.canSend || !canAttach
                              }
                              onClick={(event) => {
                                filePickerBookingId.current = selectedBookingId
                                event.currentTarget.value = ""
                              }}
                              onChange={(event) => {
                                const file = event.currentTarget.files?.[0]
                                const bookingId = filePickerBookingId.current
                                filePickerBookingId.current = null
                                if (file && bookingId)
                                  setAttachmentDraft({
                                    file,
                                    bookingId,
                                  })
                              }}
                            />
                            <ConversationTools
                              sheetContainer={sheetContainer}
                              onOpenSheet={() => {
                                setSchedulingMeeting(false)
                                setActiveWorkflowDraft(null)
                                setProjectSetup(null)
                              }}
                              workflow={workflow}
                              bookings={conversationBookings}
                              workflows={Object.values(bookingControls)
                                .map((booking) => booking.workflow)
                                .filter(
                                  (booking): booking is Workflow =>
                                    booking !== null,
                                )}
                              isClient={isClient}
                              isManager={
                                isStaff &&
                                (history.conversation.head?.id === account.id ||
                                  Boolean(workflow?.permissions.manage))
                              }
                              canSend={history.canSend}
                              loading={
                                controls.loading ||
                                (!workflow && !controls.error)
                              }
                              busy={controls.busy}
                              error={controls.error}
                              onSelectBooking={(id) => {
                                setSelectedBookingId(id)
                                setActiveWorkflowDraft(null)
                              }}
                              onDraft={(action) => {
                                setSchedulingMeeting(false)
                                setActiveWorkflowDraft(action)
                              }}
                              onScheduleMeeting={() => {
                                setActiveWorkflowDraft(null)
                                setProjectSetup(null)
                                setSchedulingMeeting(true)
                              }}
                              onActivate={() => openProjectSetup("activation")}
                              onAttach={() => fileInput.current?.click()}
                              onRetry={() => void refreshWorkflow()}
                            />
                          </>
                        }
                      />
                    </Form>
                  )}
                </div>
              </>
            )}
          </div>
        </ConversationSurface>
        {history?.conversation && (
          <ConversationDetailsPanel
            open={showInformation}
            description={participantName}
            onClose={() => setContextPanelOpen(false)}
            busy={controls.busy}
          >
            <TabsList
              aria-label="Conversation information sections"
              variant="underline"
              className="shrink-0 items-end gap-2 overflow-hidden border-[color:var(--portal-border,#cbd5e1)] px-4"
            >
              <TabsTrigger
                value="conversation"
                variant="underline"
                className="relative -mb-px min-w-0 flex-1 shrink justify-center border-b-4 px-1 text-center whitespace-normal data-[state=active]:border-b-[color:var(--portal-brand,#203f8c)] data-[state=active]:text-[color:var(--portal-selected-text,#203f8c)]"
              >
                Conversation info
              </TabsTrigger>
              <TabsTrigger
                value="bookings"
                variant="underline"
                className="relative -mb-px min-w-0 flex-1 shrink justify-center border-b-4 px-1 text-center whitespace-normal data-[state=active]:border-b-[color:var(--portal-brand,#203f8c)] data-[state=active]:text-[color:var(--portal-selected-text,#203f8c)]"
              >
                Booked services
              </TabsTrigger>
              <TabsTrigger
                value="files"
                variant="underline"
                className="relative -mb-px min-w-0 flex-1 shrink justify-center border-b-4 px-1 text-center whitespace-normal data-[state=active]:border-b-[color:var(--portal-brand,#203f8c)] data-[state=active]:text-[color:var(--portal-selected-text,#203f8c)]"
              >
                Files and media
              </TabsTrigger>
            </TabsList>
            <WorkflowContextPanel
              id={`request-context-${requestId}`}
              informationView
              activeTab={informationTab}
              workflow={workflow}
              hasSelectedBooking={Boolean(selectedBookingId)}
              controls={controls}
              bookingSummary={
                workflow ? (
                  <section className="rounded-xl border border-[color:var(--portal-border,#e8ebef)] bg-transparent p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="m-0 text-sm font-semibold text-[color:var(--portal-foreground,#182235)]">
                          {workflow.request.serviceName}
                        </h3>
                        <p className="mt-1 mb-0 text-[10px] text-[color:var(--portal-muted-foreground,#738096)] [overflow-wrap:anywhere]">
                          {workflow.request.referenceNumber ||
                            workflow.request.id}
                        </p>
                      </div>
                      <span className="rounded-full bg-[var(--portal-selected,#edf1f8)] px-2 py-1 text-[10px] font-medium text-[color:var(--portal-selected-text,#203f8c)]">
                        {humanizeEnum(workflow.state)}
                      </span>
                    </div>
                    <div
                      className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--portal-skeleton,#e1e6ee)]"
                      aria-label="Workflow progress"
                    >
                      <div
                        className="h-full rounded-full bg-[var(--portal-brand,#294a9b)]"
                        style={{
                          width: `${bookingProgress(workflow.state, workflow.previousState)}%`,
                        }}
                      />
                    </div>
                  </section>
                ) : null
              }
              conversationOverview={
                history?.conversation ? (
                  <>
                    <section className="flex flex-col items-center rounded-xl border border-[color:var(--portal-border,#e8ebef)] px-3 py-5 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <Avatar
                          name={participantName}
                          imageUrl={
                            isClient
                              ? history.conversation.head?.imageUrl
                              : history.conversation.client?.imageUrl
                          }
                          className="size-16"
                        />
                        <div className="min-w-0">
                          <p className="m-0 truncate text-sm font-semibold text-[color:var(--portal-foreground,#182235)]">
                            {participantName}
                          </p>
                          <p className="mt-0.5 mb-0 text-[10px] text-[color:var(--portal-muted-foreground,#8791a2)]">
                            {isClient ? "Department head" : "Client"} ·{" "}
                            {history.conversation.department.name} ·{" "}
                            {humanizeEnum(
                              history.conversation.status || "ACTIVE",
                            )}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-4 text-xs"
                        onClick={() => setContextPanelOpen(false)}
                      >
                        Messages
                      </Button>
                    </section>
                  </>
                ) : null
              }
              bookingSelector={
                <>
                  {" "}
                  <WorkflowDisclosure
                    title={`Booked services · ${conversationBookings.length}`}
                    open
                  >
                    {!conversationBookings.length && (
                      <p className="m-0 text-[11px] text-[color:var(--portal-secondary-text,#52627a)]">
                        No current booked services.
                      </p>
                    )}
                    <div className="space-y-2">
                      {conversationBookings.map((booking) => {
                        const selected = booking.id === selectedBookingId
                        return (
                          <button
                            key={booking.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setSelectedBookingId(booking.id)
                              setActiveWorkflowDraft(null)
                            }}
                            className={cn(
                              "w-full rounded-xl border p-3 text-left transition-colors",
                              selected
                                ? "border-[color:var(--portal-ring,#294a9b)] bg-[var(--portal-selected,#edf1f8)]"
                                : "border-[color:var(--portal-border,#e8ebef)] bg-transparent hover:bg-[var(--portal-hover,#e9edf3)]",
                            )}
                          >
                            <span className="block truncate text-[11px] font-semibold text-[color:var(--portal-foreground,#182235)]">
                              {booking.serviceName}
                            </span>
                            <span className="mt-0.5 block truncate text-[9px] text-[color:var(--portal-secondary-text,#52627a)]">
                              {booking.referenceNumber || booking.id}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </WorkflowDisclosure>
                </>
              }
              conversationInfo={
                history?.conversation ? (
                  <WorkflowDisclosure title="Conversation info" open>
                    <DetailList className="border-0 px-0">
                      {[
                        [
                          "Client",
                          isClient
                            ? "You"
                            : history.conversation.client?.fullName ||
                              clientName ||
                              "Client",
                        ],
                        ["Department", history.conversation.department.name],
                        [
                          "Account manager",
                          history.conversation.head?.fullName ||
                            "No active manager",
                        ],
                        [
                          "Active bookings",
                          String(conversationBookings.length),
                        ],
                      ].map(([label, value]) => (
                        <DetailItem key={label} label={label}>
                          {value}
                        </DetailItem>
                      ))}
                    </DetailList>
                  </WorkflowDisclosure>
                ) : null
              }
              onViewEvent={(entityId) => {
                const log = logRef.current
                const target =
                  log?.querySelector<HTMLElement>(
                    `[data-workflow-payment="${CSS.escape(entityId)}"]`,
                  ) ?? document.getElementById(`workflow-${entityId}`)
                if (!log || !target || !log.contains(target)) return
                setContextPanelOpen(false)
                followLatestRef.current = false
                requestAnimationFrame(() => {
                  if (!log.contains(target)) return
                  log.scrollTo({
                    top:
                      log.scrollTop +
                      target.getBoundingClientRect().top -
                      log.getBoundingClientRect().top -
                      16,
                    behavior: window.matchMedia(
                      "(prefers-reduced-motion: reduce)",
                    ).matches
                      ? "auto"
                      : "smooth",
                  })
                })
              }}
            />
          </ConversationDetailsPanel>
        )}
      </Tabs>
      {workflow &&
        projectSetup?.mode === "staffing" &&
        projectSetup?.requestId === workflow.request.id &&
        workflow.permissions.manage &&
        workflow.internal &&
        workflow.approval && (
          <ProjectStaffingDialog
            key={`${projectSetup.requestId}-${projectSetup.mode}`}
            workflow={workflow}
            controls={controls}
            mode={projectSetup.mode}
            onClose={() => setProjectSetup(null)}
            onReturnFocus={() =>
              messageInputRef.current?.form
                ?.querySelector<HTMLButtonElement>(
                  '[aria-label="Open request actions"]',
                )
                ?.focus()
            }
          />
        )}
      {history?.canSend && messageActions.confirmation}
      {isClient &&
        specialistProfileOpenFor === specialistProfileKey &&
        specialistProfileTarget && (
          <SpecialistProfileDialog
            key={specialistProfileTarget.specialist.id}
            serviceId={specialistProfileTarget.serviceId}
            specialist={specialistProfileTarget.specialist}
            selected={false}
            allowSelection={false}
            onChoose={() => undefined}
            onClose={() => setSpecialistProfileOpenFor(null)}
          />
        )}
      {isStaff &&
        clientProfileOpenFor === clientProfileKey &&
        clientProfile && (
          <ClientProfileDialog
            key={clientProfile.id}
            client={clientProfile}
            onClose={() => setClientProfileOpenFor(null)}
          />
        )}
    </div>
  )
}
