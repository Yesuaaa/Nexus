"use client"

import { PageHeader } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Pill } from "@/components/ui/pill"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { canAccessPayroll } from "@/features/auth/model/permissions"
import { usePayrollDocuments } from "../hooks/use-payroll-documents"
import { PayslipsTable } from "../components/payroll-documents/payslips-table"
import { PayrollRequestsTable } from "../components/payroll-documents/payroll-requests-table"
import { PayrollDocumentDialogs } from "../components/payroll-documents/payroll-document-dialogs"
import { ApprovedRunsTable } from "../components/payroll-documents/approved-runs-table"
import { ApprovedRunDetailsSidebar } from "../components/payroll-documents/approved-run-details-sidebar"

export function PayrollDocumentsPage() {
  const documents = usePayrollDocuments()
  const {
    manage,
    canPublish,
    activeTab,
    setActiveTab,
    setRefresh,
    account,
    selectedRunId,
    refresh,
    busy,
    setSelectedRunId,
    resetForm,
    preferences,
    mutate,
    confirm,
    setConfirm,
  } = documents

  return (
    <main className={contentClass + " min-w-0 p-[clamp(16px,2.1vw,32px)]"}>
      <PageHeader
        headingId="payroll-documents-heading"
        title="Payslips & Payroll History"
        description="Manage approved payroll records, employee payslips, and publication history."
        actions={
          !manage && !canPublish ? (
            <Pill tone="neutral">Read only</Pill>
          ) : undefined
        }
      />
      <Tabs
        value={activeTab}
        onValueChange={(tab) => {
          setActiveTab(tab)
          setRefresh((value) => value + 1)
        }}
        className="mt-[18px] min-w-0"
      >
        <TabsContent value="payslips">
          <PayslipsTable documents={documents} />
        </TabsContent>
        <TabsContent value="runs">
          {canAccessPayroll(account) ? (
            <ApprovedRunsTable documents={documents} />
          ) : (
            <Alert>
              Approved run actions are available to payroll managers.
            </Alert>
          )}
        </TabsContent>
        <TabsContent value="requests">
          <PayrollRequestsTable documents={documents} />
        </TabsContent>
      </Tabs>
      {selectedRunId && (
        <ApprovedRunDetailsSidebar
          key={selectedRunId}
          runId={selectedRunId}
          refreshKey={refresh}
          manage={manage}
          canPublish={canPublish}
          busy={busy}
          onEscapeKeyDown={(event) => {
            if (confirm && !busy) {
              event.preventDefault()
              setConfirm(null)
            }
          }}
          onClose={() => setSelectedRunId("")}
          onAction={(action, run) => {
            resetForm()
            if (
              action === "publish" &&
              preferences.data?.requirePublicationConfirmation === false
            ) {
              void mutate(
                "/runs/" + encodeURIComponent(run.id) + "/publish-payslips",
              )
              return
            }
            setConfirm({ action, run })
          }}
          onChanged={() => setRefresh((value) => value + 1)}
        />
      )}
      <PayrollDocumentDialogs documents={documents} />
    </main>
  )
}
