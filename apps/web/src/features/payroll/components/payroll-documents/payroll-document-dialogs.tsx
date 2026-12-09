"use client"

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { humanizeEnum } from "@/lib/format"
import type { PayrollDocumentsState } from "../../hooks/use-payroll-documents"
import { IndividualPayslipDetails } from "./individual-payslip-details"
import { PayrollRequestPanel } from "./payroll-request-panel"

/** Confirmations and detail panels for payroll documents. */
export function PayrollDocumentDialogs({
  documents,
}: {
  documents: PayrollDocumentsState
}) {
  const {
    confirm,
    discardResponseConfirm,
    selected,
    setDiscardResponseConfirm,
    setSelected,
    resetForm,
    busy,
    error,
    setConfirm,
    mutate,
    withdrawal,
    withdrawalError,
    setWithdrawal,
    setWithdrawalError,
    withdrawConcern,
    slip,
    staff,
    setSlip,
    download,
    setRelated,
    setCreate,
  } = documents
  const confirmCalculation = confirm?.run.latestCalculation
  const confirmEmployeeCount =
    confirmCalculation?.payslipEmployeeCount ??
    (confirmCalculation
      ? confirmCalculation.calculatedItemCount +
        confirmCalculation.reviewItemCount +
        confirmCalculation.blockedItemCount
      : 0)
  const confirmGeneratedCount = confirmCalculation?.payslipGeneratedCount ?? 0
  const confirmMissingCount = Math.max(
    confirmEmployeeCount - confirmGeneratedCount,
    0,
  )
  return (
    <>
      {discardResponseConfirm && (
        <ConfirmationDialog
          title="Discard unsaved response?"
          subject={selected ? humanizeEnum(selected.type) : undefined}
          description="Your response changes haven't been saved. Close without saving?"
          confirmLabel="Discard changes"
          pendingLabel="Discarding…"
          pending={false}
          destructive={false}
          onClose={() => setDiscardResponseConfirm(false)}
          onConfirm={() => {
            setDiscardResponseConfirm(false)
            setSelected(null)
            resetForm()
          }}
        />
      )}
      {confirm && (
        <ConfirmationDialog
          title={
            confirm.action === "generate"
              ? "Generate payslips?"
              : "Publish payslips?"
          }
          subject={confirm.run.period.cutoffLabel}
          description={
            confirm.action === "generate"
              ? `Create ${confirmMissingCount} private PDFs from approved revision ${confirmCalculation?.revision ?? "—"}. ${confirmMissingCount} payslips are not generated yet.`
              : `Make ${confirmGeneratedCount} generated payslips available to employees. ${confirmMissingCount} documents are still missing.`
          }
          confirmLabel={confirm.action === "generate" ? "Generate" : "Publish"}
          pendingLabel="Saving…"
          pending={busy}
          destructive={false}
          error={error}
          onClose={() => setConfirm(null)}
          onConfirm={() =>
            void mutate(
              "/runs/" +
                encodeURIComponent(confirm.run.id) +
                "/" +
                confirm.action +
                "-payslips",
            )
          }
        />
      )}
      {withdrawal && (
        <ConfirmationDialog
          title="Delete concern?"
          subject={humanizeEnum(withdrawal.type)}
          description="Are you sure you want to delete this payroll concern? This action will remove it from your active concerns."
          confirmLabel="Delete concern"
          pendingLabel="Deleting…"
          pending={busy}
          destructive
          error={withdrawalError}
          onClose={() => {
            if (!busy) {
              setWithdrawal(null)
              setWithdrawalError("")
            }
          }}
          onConfirm={() => void withdrawConcern()}
        />
      )}
      {slip && (
        <IndividualPayslipDetails
          key={slip.id}
          slip={slip}
          onClose={() => setSlip(null)}
          onDownload={() => download(slip)}
          onRaiseConcern={
            staff
              ? () => {
                  resetForm()
                  setRelated(slip.id)
                  setCreate(true)
                }
              : undefined
          }
        />
      )}
      <PayrollRequestPanel documents={documents} />
    </>
  )
}
