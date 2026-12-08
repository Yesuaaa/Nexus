"use client"

import { useState, type RefObject } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence } from "motion/react"
import { WorkflowDraftFrame } from "@/features/request-workflow/components/workflow-draft-frame"
import { WorkflowDraftFooter } from "@/features/request-workflow/components/workflow-draft-footer"
import {
  CalendarDays,
  Check,
  CircleHelp,
  FileText,
  Paperclip,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuArrow,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Workflow } from "@/features/request-workflow/model/workflow"
import type { WorkflowDraftAction } from "@/features/request-workflow/components/workflow-action-draft"
import { humanizeEnum } from "@/lib/format"
import { useAsyncResource } from "@/lib/use-async-resource"
import { getWorkflow } from "@/features/request-workflow/api/workflow-api"
import type { ConversationBooking } from "../api/request-conversations-api"
import {
  ConversationToolsContent,
  ConversationToolsIcon,
  ConversationToolsSheet,
} from "./conversation-tools-motion"

type Tool = {
  id:
    | Extract<WorkflowDraftAction, "request-information" | "quotation">
    | "schedule-consultation"
    | "attachment"
    | "activation"
  label: string
  description: string
  icon: LucideIcon
  managerOnly?: boolean
  stages?: readonly Workflow["state"][]
}

const tools: Tool[] = [
  {
    id: "attachment",
    label: "Attach file",
    description:
      "Share a supporting file for a booking, such as a brief, reference, or document.",
    icon: Paperclip,
    stages: [
      "CONSULTATION",
      "QUOTATION_PENDING",
      "CLIENT_APPROVAL",
      "REVISION_REQUESTED",
      "AGREEMENT_PAYMENT_PENDING",
      "READY_FOR_ACTIVATION",
      "ACTIVE_PROJECT",
    ],
  },
  {
    id: "request-information",
    label: "Request information",
    description:
      "Ask the client for details or documents needed for a booking and track their response.",
    icon: CircleHelp,
    stages: [
      "CONSULTATION",
      "QUOTATION_PENDING",
      "CLIENT_APPROVAL",
      "REVISION_REQUESTED",
      "AGREEMENT_PAYMENT_PENDING",
      "READY_FOR_ACTIVATION",
    ],
    managerOnly: true,
  },
  {
    id: "schedule-consultation",
    label: "Schedule consultation/meeting",
    description:
      "Arrange a general meeting with the client or discuss one or more booked services.",
    icon: CalendarDays,
    managerOnly: true,
  },
  {
    id: "quotation",
    label: "Create quotation",
    description:
      "Prepare a proposal with the scope, deliverables, pricing, timeline, and payment terms for a booking.",
    icon: FileText,
    stages: [
      "CONSULTATION",
      "QUOTATION_PENDING",
      "CLIENT_APPROVAL",
      "REVISION_REQUESTED",
    ],
    managerOnly: true,
  },
  {
    id: "activation",
    label: "Project activation",
    description:
      "Activate a paid service and open its project workspace once staffing is approved.",
    icon: Check,
    stages: ["READY_FOR_ACTIVATION"],
    managerOnly: true,
  },
]

function unavailableReason(tool: Tool, workflow: Workflow): string | null {
  if (tool.managerOnly && !workflow.permissions.manage)
    return "Only the department head can use this tool for this booking."
  if (tool.stages && !tool.stages.includes(workflow.state))
    return "This action is not available at the current booking stage."
  return null
}

export function ConversationTools({
  workflow,
  bookings,
  workflows,
  isClient,
  isManager,
  canSend,
  loading,
  busy,
  error,
  onSelectBooking,
  onDraft,
  onScheduleMeeting,
  onActivate,
  onAttach,
  onRetry,
  sheetContainer,
  onOpenSheet,
}: {
  workflow: Workflow | null
  bookings: ConversationBooking[]
  workflows: Workflow[]
  isClient: boolean
  isManager: boolean
  canSend: boolean
  loading: boolean
  busy: boolean
  error: string
  onSelectBooking: (id: string) => void
  onDraft: (action: WorkflowDraftAction) => void
  onScheduleMeeting: () => void
  onActivate: () => void
  onAttach: () => void
  onRetry: () => void
  sheetContainer: RefObject<HTMLDivElement | null>
  onOpenSheet: () => void
}) {
  const [tool, setTool] = useState<Tool | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const showSheet =
    tool?.id === "attachment" ||
    tool?.id === "request-information" ||
    tool?.id === "quotation" ||
    tool?.id === "activation"
  const [targetId, setTargetId] = useState<string | null>(null)
  const latestWorkflows = new Map(
    workflows.map((snapshot) => [snapshot.request.id, snapshot]),
  )
  if (workflow) latestWorkflows.set(workflow.request.id, workflow)
  const currentStages = bookings.length
    ? bookings.map(
        (booking) =>
          latestWorkflows.get(booking.id)?.state ?? booking.workflowState,
      )
    : workflow
      ? [workflow.state]
      : []
  const relevantTools = tools.filter(
    (item) =>
      (!item.managerOnly || isManager) &&
      (!item.stages ||
        currentStages.some((stage) => item.stages?.includes(stage))),
  )
  const bookingIdsKey = JSON.stringify(
    bookings.length
      ? bookings.map((booking) => booking.id)
      : workflow
        ? [workflow.request.id]
        : [],
  )
  const toolId = tool?.id
  // Check every booking's latest workflow before offering it for this tool.
  const options = useAsyncResource(
    async (signal) => {
      const ids = JSON.parse(bookingIdsKey) as string[]
      const results = await Promise.all(
        ids.map(async (id) => {
          try {
            return await getWorkflow(id, signal)
          } catch {
            return null
          }
        }),
      )
      return {
        workflows: results.filter((item): item is Workflow => item !== null),
        failed: results.some((item) => item === null),
      }
    },
    [toolId, bookingIdsKey],
    { enabled: Boolean(toolId) },
  )
  const checkingOptions = !toolId || options.loading
  const candidates =
    !checkingOptions && tool
      ? (options.data?.workflows ?? [])
          .map((snapshot) =>
            workflow?.request.id === snapshot.request.id &&
            workflow.version > snapshot.version
              ? workflow
              : snapshot,
          )
          .filter((snapshot) => unavailableReason(tool, snapshot) === null)
          .map((snapshot) => snapshot.request)
      : []
  const targetWorkflow = workflow?.request.id === targetId ? workflow : null
  const reason =
    tool && targetWorkflow ? unavailableReason(tool, targetWorkflow) : null
  const ready = Boolean(
    tool &&
    targetWorkflow &&
    candidates.some((booking) => booking.id === targetId) &&
    !reason &&
    !loading &&
    !busy &&
    canSend,
  )

  function proceed() {
    if (!ready || !tool) return
    setTool(null)
    switch (tool.id) {
      case "schedule-consultation":
        onScheduleMeeting()
        break
      case "attachment":
        onAttach()
        break
      case "activation":
        onActivate()
        break
      default:
        onDraft(tool.id)
    }
  }

  const selection = (
    <div className="space-y-4">
      <fieldset className="m-0 min-w-0 space-y-2 border-0 p-0">
        <legend className="sr-only">
          Booking for {tool?.label.toLowerCase()}
        </legend>
        {candidates.map((booking) => (
          <label
            key={booking.id}
            className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[color:var(--portal-border,#dce3ee)] px-2.5 py-2 has-checked:border-[color:var(--portal-brand,#294a9b)] has-checked:bg-[var(--portal-selected,#edf1f8)]"
          >
            <input
              type="radio"
              name="tool-booking"
              value={booking.id}
              checked={targetId === booking.id}
              disabled={busy}
              onChange={() => {
                setTargetId(booking.id)
                onSelectBooking(booking.id)
              }}
              className="mt-1 accent-[var(--portal-brand,#203f8c)]"
            />
            <span className="min-w-0 text-xs">
              <span className="block font-semibold">{booking.serviceName}</span>
              <span className="mt-1 block text-[10px] break-all text-[color:var(--portal-secondary-text,#52627a)]">
                {booking.referenceNumber || booking.id}
              </span>
            </span>
          </label>
        ))}
        {checkingOptions && (
          <p
            role="status"
            className="text-xs text-[color:var(--portal-secondary-text,#52627a)]"
          >
            Checking eligible services…
          </p>
        )}
        {!checkingOptions && !candidates.length && (
          <p className="text-xs text-[color:var(--portal-secondary-text,#52627a)]">
            No eligible services for this action.
          </p>
        )}
        {!checkingOptions && options.data?.failed && (
          <div
            role="status"
            className="text-xs text-[color:var(--portal-secondary-text,#52627a)]"
          >
            <p>Some services could not be checked.</p>
            <Button
              variant="outline"
              onClick={options.retry}
              className="text-xs"
            >
              Retry booking options
            </Button>
          </div>
        )}
      </fieldset>
      {targetId && (loading || (!targetWorkflow && !error)) && (
        <p
          role="status"
          className="m-0 text-xs text-[color:var(--portal-secondary-text,#52627a)]"
        >
          Loading booking tools…
        </p>
      )}
      {targetId && !loading && error && (
        <div
          role="status"
          className="text-xs text-[color:var(--portal-secondary-text,#52627a)]"
        >
          <p>Couldn't load tools for this booking. {error}</p>
          <Button variant="outline" onClick={onRetry} className="text-xs">
            Retry booking tools
          </Button>
        </div>
      )}
      {targetWorkflow && !loading && (
        <div className="text-xs text-[color:var(--portal-secondary-text,#52627a)]">
          <p className="m-0">
            Current stage: {humanizeEnum(targetWorkflow.state)}
          </p>
          {reason && (
            <p role="status" className="mt-2 mb-0 leading-5">
              {reason}
            </p>
          )}
        </div>
      )}
    </div>
  )
  const actions = (
    <>
      <Button
        variant="outline"
        onClick={() => setTool(null)}
        className="text-xs"
      >
        Cancel
      </Button>
      <Button
        disabled={!ready}
        onClick={proceed}
        variant="brand"
        className="text-xs"
      >
        Continue
      </Button>
    </>
  )

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            aria-label={
              isClient ? "Open attachment options" : "Open request actions"
            }
            variant="brand"
            className="size-10 shrink-0 rounded-full p-0"
          >
            <ConversationToolsIcon open={menuOpen} />
          </Button>
        </DropdownMenuTrigger>
        <ConversationToolsContent open={menuOpen} hasPointer>
          <DropdownMenuArrow asChild width={14} height={7}>
            <svg
              viewBox="0 0 14 7"
              className="-translate-y-px"
              aria-hidden="true"
            >
              <path d="M0 0H14L7 7Z" fill="var(--portal-elevated, white)" />
              <path
                d="M0 0L7 7L14 0"
                fill="none"
                stroke="var(--portal-border, #dce3ee)"
              />
            </svg>
          </DropdownMenuArrow>
          <div className="max-h-[calc(var(--radix-dropdown-menu-content-available-height)-1rem)] overflow-y-auto">
            <DropdownMenuLabel className="px-2.5 py-2 text-[10px] text-[color:var(--portal-secondary-text,#52627a)]">
              Conversation tools
            </DropdownMenuLabel>
            {relevantTools
              .filter((item) => !item.managerOnly || isManager)
              .map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  disabled={busy || !canSend}
                  onSelect={() => {
                    if (item.id === "schedule-consultation") {
                      setTool(null)
                      onScheduleMeeting()
                      return
                    }
                    if (
                      item.id === "attachment" ||
                      item.id === "request-information" ||
                      item.id === "quotation" ||
                      item.id === "activation"
                    )
                      onOpenSheet()
                    setTargetId(null)
                    setTool(item)
                  }}
                  className="min-h-9 cursor-pointer gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium focus:bg-[var(--portal-hover,#f1f4fa)] focus:text-[color:var(--portal-selected-text,#203f8c)]"
                >
                  <item.icon aria-hidden="true" />
                  {item.label}
                </DropdownMenuItem>
              ))}
            {!relevantTools.length && (
              <p className="m-0 px-2.5 py-2 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                No actions available for the current bookings.
              </p>
            )}
          </div>
        </ConversationToolsContent>
      </DropdownMenu>
      {sheetContainer.current &&
        createPortal(
          <AnimatePresence>
            {showSheet && tool && (
              <ConversationToolsSheet className="absolute right-5 bottom-full left-5 z-10 max-w-[400px] after:pointer-events-none after:absolute after:bottom-[3px] after:left-[14px] after:size-2.5 after:rotate-45 after:border-r after:border-b after:border-[color:var(--portal-border,#d8e1ef)] after:bg-[var(--portal-elevated,white)] max-[767px]:right-3 max-[767px]:left-3">
                <WorkflowDraftFrame
                  title={`${tool.label}: choose a booking`}
                  description={
                    tool.description +
                    " Choose the service this tool applies to."
                  }
                  onClose={() => setTool(null)}
                  closeDisabled={busy}
                  meetingLayout
                >
                  <div className="space-y-4">
                    {selection}
                    <WorkflowDraftFooter fullBleed>
                      {actions}
                    </WorkflowDraftFooter>
                  </div>
                </WorkflowDraftFrame>
              </ConversationToolsSheet>
            )}
          </AnimatePresence>,
          sheetContainer.current,
        )}
      <Dialog
        open={Boolean(tool && !showSheet)}
        onOpenChange={(open) => {
          if (!open) setTool(null)
        }}
      >
        <DialogContent
          className="z-[141] max-h-[85dvh] w-[calc(100%-32px)] max-w-md overflow-y-auto rounded-2xl border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] text-[color:var(--portal-foreground,#182235)]"
          overlayClassName="z-[140] bg-[var(--portal-backdrop,rgb(20_33_61_/_35%))]"
        >
          <DialogTitle className="pr-5 text-sm">
            {tool?.label}: choose a booking
          </DialogTitle>
          <DialogDescription className="text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)]">
            {tool?.description}
            <span className="mt-2 block">
              Choose the service this tool applies to.
            </span>
          </DialogDescription>
          {selection}
          <DialogFooter className="gap-2">{actions}</DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
