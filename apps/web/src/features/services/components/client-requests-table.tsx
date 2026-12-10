import { ClientRowTable } from "@/components/ui/client-row-table"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import { useRouter } from "next/navigation"
import { Copy, Eye, MessageSquare, XCircle } from "lucide-react"
import { sileo } from "@/lib/toast"
import { useState, type ReactNode } from "react"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { cancelClientServiceRequest } from "../api/client-services-api"
import { Pill } from "@/components/ui/pill"
import {
  RowActionLabel,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu"
import type { ServiceRequestSummary } from "../api/client-services-api"
import { serviceRequestStatuses } from "../model/service-request-status"
import { ServiceIcon } from "./service-icon"
import type { ServiceIconKey } from "../api/services-api"
import { errorMessage } from "@/lib/error-message"

type RequestRowVisual = {
  iconClassName: string
  iconKey: ServiceIconKey
}

function requestRowVisual(serviceName: string): RequestRowVisual {
  const normalizedName = serviceName.toLocaleLowerCase()

  if (
    normalizedName.includes("community") ||
    normalizedName.includes("social")
  ) {
    return {
      iconClassName: "text-[color:var(--portal-success,#19864a)]",
      iconKey: "social",
    }
  }

  if (
    normalizedName.includes("marketing") ||
    normalizedName.includes("advertising") ||
    normalizedName.includes("campaign")
  ) {
    return {
      iconClassName: "text-[color:var(--portal-chart-purple,#6547d7)]",
      iconKey: "advertising",
    }
  }

  if (normalizedName.includes("search") || normalizedName.includes("seo")) {
    return {
      iconClassName: "text-[color:var(--portal-selected-text,#245bc4)]",
      iconKey: "search",
    }
  }

  if (
    normalizedName.includes("web") ||
    normalizedName.includes("development") ||
    normalizedName.includes("code")
  ) {
    return {
      iconClassName: "text-[color:var(--portal-selected-text,#245bc4)]",
      iconKey: "code",
    }
  }

  return {
    iconClassName: "text-[color:var(--portal-chart-purple,#6547d7)]",
    iconKey: "business",
  }
}

function RequestActions({
  request,
  onView,
  onCancelled,
}: {
  request: ServiceRequestSummary
  onView: (request: ServiceRequestSummary) => void
  onCancelled: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function cancelRequest() {
    setPending(true)
    setError("")
    try {
      await cancelClientServiceRequest(request)
      setConfirming(false)
      onCancelled()
    } catch (reason) {
      setError(errorMessage(reason, "Could not cancel this request."))
    } finally {
      setPending(false)
    }
  }
  async function copyReference() {
    try {
      await navigator.clipboard.writeText(request.referenceNumber || request.id)
      sileo.success({ title: "Reference copied" })
    } catch {
      sileo.error({ title: "Could not copy reference" })
    }
  }
  const chatAvailable = Boolean(request.acceptedDepartmentId)
  const requestName = request.service.name
  return (
    <>
      <RowActionsMenu
        triggerLabel={`More actions for ${requestName}`}
        items={[
          {
            action: "view" as const,
            label: <RowActionLabel icon={Eye}>View request</RowActionLabel>,
          },
          {
            action: "copy" as const,
            label: <RowActionLabel icon={Copy}>Copy reference</RowActionLabel>,
          },
          {
            action: "chat" as const,
            label: (
              <RowActionLabel icon={MessageSquare}>
                {chatAvailable
                  ? "Go to chat"
                  : "Chat available after acceptance"}
              </RowActionLabel>
            ),
            disabled: !chatAvailable,
          },
          ...(request.status === "ACTIVATED" && request.project
            ? [
                {
                  // An active project is cancelled through a request to the
                  // department, made from its page.
                  action: "project" as const,
                  label: (
                    <RowActionLabel icon={XCircle}>
                      Go to project to cancel
                    </RowActionLabel>
                  ),
                  separatorBefore: true,
                },
              ]
            : []),
          ...(!["ACTIVATED", "CLOSED", "CANCELLED", "CONCLUDED"].includes(
            request.status,
          )
            ? [
                {
                  action: "cancel" as const,
                  label: (
                    <RowActionLabel icon={XCircle}>
                      Cancel request
                    </RowActionLabel>
                  ),
                  separatorBefore: true,
                  className:
                    "text-[color:var(--portal-danger,#c33945)] focus:bg-[var(--portal-danger-hover,#fff0f1)] focus:text-[color:var(--portal-danger,#c33945)]",
                },
              ]
            : []),
        ]}
        onAction={(action) => {
          if (action === "view") onView(request)
          if (action === "copy") void copyReference()
          if (action === "chat")
            router.push(`/messages?request=${encodeURIComponent(request.id)}`)
          if (action === "project" && request.project)
            router.push(`/projects/${encodeURIComponent(request.project.id)}`)
          if (action === "cancel") {
            setError("")
            setConfirming(true)
          }
        }}
      />
      {confirming && (
        <ConfirmationDialog
          title="Cancel this request?"
          subject={requestName}
          description="Your request will be cancelled. This action cannot be undone."
          confirmLabel="Cancel request"
          pendingLabel="Cancelling…"
          pending={pending}
          error={error}
          onClose={() => setConfirming(false)}
          onConfirm={() => void cancelRequest()}
        />
      )}
    </>
  )
}

export function RequestStatus({
  status,
}: {
  status: ServiceRequestSummary["status"]
}) {
  const value = serviceRequestStatuses[status]
  return <Pill tone={value.tone}>{value.label}</Pill>
}

export function ClientRequestsTable({
  requests,
  onView,
  onCancelled,
  viewKey,
  quickKey,
  onRowsSettled,
  emptyMessage,
  loading,
  error,
  onRetry,
}: {
  viewKey: string
  quickKey: string
  onRowsSettled?: () => void
  emptyMessage: ReactNode
  loading: boolean
  error?: string
  onRetry?: () => void
  requests: ServiceRequestSummary[]
  onView: (request: ServiceRequestSummary) => void
  onCancelled: () => void
}) {
  const { formatDate } = useDatePreferences()
  return (
    <ClientRowTable
      items={requests}
      viewKey={viewKey}
      quickKey={quickKey}
      caption="Your service requests"
      ariaLabel="Your service requests"
      variant="flat"
      columns={[
        { className: "w-[35%]", label: "Service and package" },
        { className: "w-[22%]", label: "Reference" },
        { className: "w-[16%]", label: "Status" },
        { className: "w-[17%]", label: "Submitted" },
        { className: "w-[10%]", label: "Actions" },
      ]}
      emptyContent={emptyMessage}
      error={error}
      onRetry={onRetry}
      ariaBusy={loading}
      onRowsSettled={onRowsSettled}
      renderRow={(request) => {
        const visual = requestRowVisual(request.service.name)
        return (
          <>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--portal-selected,#e8eef9)] ${visual.iconClassName}`}
                >
                  <ServiceIcon iconKey={visual.iconKey} size={19} />
                </span>
                <div className="min-w-0">
                  <span className="block break-words font-semibold text-[color:var(--portal-foreground,#17243b)]">
                    {request.service.name}
                  </span>
                  <span className="mt-1 block text-[11px] text-[color:var(--portal-muted-foreground,#738096)]">
                    {request.packageName ||
                      request.package?.name ||
                      "Standard service"}
                  </span>
                </div>
              </div>
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle break-all text-[color:var(--portal-secondary-text,#52627a)]">
              {request.referenceNumber || request.id}
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle">
              <RequestStatus status={request.status} />
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle text-[color:var(--portal-secondary-text,#52627a)]">
              <time dateTime={request.createdAt}>
                {formatDate(request.createdAt)}
              </time>
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 text-right align-middle">
              <RequestActions
                request={request}
                onView={onView}
                onCancelled={onCancelled}
              />
            </td>
          </>
        )
      }}
    />
  )
}
