import type { ReactNode } from "react"
import { Form } from "@/components/ui/form"
import { focusRing } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { buttonTones } from "@/components/ui/button-variants"
import { DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Modal } from "@/components/ui/modal"
import {
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { cn } from "@/lib/utils"

const buttonClass = `inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-[9px] border border-transparent px-[15px] text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${focusRing}`

/**
 * Centered confirm for a single action, destructive (red) by default.
 * Mount it while it should be open, or control it with `open`.
 */
export function ConfirmationDialog({
  open = true,
  presentation = "modal",
  readable = false,
  title,
  subject,
  description,
  children,
  confirmLabel,
  pendingLabel,
  cancelLabel = "Cancel",
  pending,
  confirmDisabled = false,
  destructive = true,
  error = "",
  onClose,
  onConfirm,
}: {
  open?: boolean
  presentation?: "modal" | "panel"
  readable?: boolean
  title: string
  /** Name of the thing being acted on, shown in bold under the title. */
  subject?: ReactNode
  description: ReactNode
  children?: ReactNode
  confirmLabel: string
  pendingLabel: string
  cancelLabel?: string
  pending: boolean
  confirmDisabled?: boolean
  destructive?: boolean
  error?: string
  onClose: () => void
  onConfirm: () => void
}) {
  const panel = useSidePanel(onClose)
  if (presentation === "panel") {
    return (
      <SidePanel
        readable={readable}
        open={open && panel.open}
        onOpenChange={panel.onOpenChange}
        busy={pending}
        dismissible={false}
      >
        <SidePanelHeader
          title={title}
          description={subject ?? description}
          wrapDescription
          closeDisabled={pending}
        />
        <Form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (!pending && !confirmDisabled) onConfirm()
          }}
        >
          <SidePanelBody>
            {subject != null && (
              <p className="m-0 text-sm text-muted-foreground">{description}</p>
            )}
            {children}
            {error && <Alert variant="text">{error}</Alert>}
          </SidePanelBody>
          <SidePanelFooter>
            <SidePanelButton
              variant="secondary"
              disabled={pending}
              onClick={() => panel.close()}
            >
              {cancelLabel}
            </SidePanelButton>
            <SidePanelButton
              type="submit"
              variant={destructive ? "danger" : "primary"}
              disabled={pending || confirmDisabled}
            >
              {pending ? pendingLabel : confirmLabel}
            </SidePanelButton>
          </SidePanelFooter>
        </Form>
      </SidePanel>
    )
  }
  return (
    <Modal
      open={open}
      size="sm"
      elevated
      closeOnOutsideClick
      busy={pending}
      onClose={onClose}
    >
      <Form
        onSubmit={(event) => {
          event.preventDefault()
          if (!pending && !confirmDisabled) onConfirm()
        }}
      >
        <div className="p-5">
          <DialogTitle className="m-0 text-lg font-[650] tracking-[-0.03em]">
            {title}
          </DialogTitle>
          {subject !== undefined && subject !== null && subject !== "" && (
            <p className="mt-3 mb-0 text-sm font-medium break-words">
              {subject}
            </p>
          )}
          <DialogDescription className="mt-2 mb-0 text-xs leading-relaxed text-[color:var(--portal-muted-foreground,#738096)]">
            {description}
          </DialogDescription>
          {children}
          {error && (
            <Alert variant="text" className="mt-3">
              {error}
            </Alert>
          )}
        </div>
        <footer className="flex justify-end gap-2 border-t border-[color:var(--portal-border,#eceef1)] px-5 py-4">
          <button
            type="button"
            className={cn(buttonClass, buttonTones.brandOutline)}
            disabled={pending}
            onClick={onClose}
            autoFocus
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={cn(
              buttonClass,
              destructive ? buttonTones.danger : buttonTones.brand,
            )}
            disabled={pending || confirmDisabled}
          >
            {pending ? pendingLabel : confirmLabel}
          </button>
        </footer>
      </Form>
    </Modal>
  )
}
