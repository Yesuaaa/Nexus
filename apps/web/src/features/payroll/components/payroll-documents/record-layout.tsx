"use client"

import type { ReactNode } from "react"
import {
  DataTableSkeletonRows,
  TableSkeletonBody,
} from "@/components/ui/data-table-skeleton"
import {
  DataTableErrorRow,
  DataTableEmptyRow,
  managementTableGridClass,
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
} from "@/components/ui/responsive-data-table"
import {
  SidePanel,
  SidePanelBody,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { Modal, ModalBody, ModalHeader } from "@/components/ui/modal"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  TablePaginationFooter,
  pageRange,
} from "@/components/ui/table-pagination-footer"
import { cn } from "@/lib/utils"
import type { Page } from "../../model/payroll-documents"

export const staffPayslipGrid = `${managementTableGridClass} grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)_minmax(0,.7fr)_minmax(0,1fr)_6rem]`

export const staffRequestGrid = `${managementTableGridClass} grid-cols-[minmax(0,1.5fr)_minmax(0,.8fr)_minmax(0,1fr)_6rem]`

export const staffTableRow =
  "min-h-14 bg-background text-xs text-foreground @max-[900px]:grid-cols-2 @max-[900px]:items-start"

export const staffTableFieldLabel =
  "mb-1 hidden text-[11px] text-muted-foreground @max-[900px]:block"

export function PayrollSidePanel({
  title,
  description,
  onClose,
  busy,
  preventClose = false,
  onPreventClose,
  children,
  footer,
  compact = false,
}: {
  title: string
  description: string
  onClose: () => void
  busy?: boolean
  preventClose?: boolean
  onPreventClose?: () => void
  children: ReactNode
  footer?: ReactNode
  compact?: boolean
}) {
  const panel = useSidePanel(onClose)
  function handleOpenChange(open: boolean) {
    if (!open && preventClose) {
      onPreventClose?.()
      return
    }
    panel.onOpenChange(open)
  }
  return (
    <SidePanel open={panel.open} onOpenChange={handleOpenChange} busy={busy}>
      <SidePanelHeader
        title={title}
        description={description}
        closeDisabled={busy}
      />
      <SidePanelBody density={compact ? "compact" : "default"}>
        {children}
      </SidePanelBody>
      {footer}
    </SidePanel>
  )
}

export function PayrollRecordDetail({
  sidePanel,
  title,
  description,
  onClose,
  busy,
  children,
  footer,
  preventClose,
  onPreventClose,
  compact,
}: {
  sidePanel: boolean
  title: string
  description: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
  footer?: ReactNode
  preventClose?: boolean
  onPreventClose?: () => void
  compact?: boolean
}) {
  if (sidePanel)
    return (
      <PayrollSidePanel
        title={title}
        description={description}
        onClose={onClose}
        busy={busy}
        preventClose={preventClose}
        onPreventClose={onPreventClose}
        footer={footer}
        compact={compact}
      >
        {children}
      </PayrollSidePanel>
    )
  return (
    <Modal
      open
      size="lg"
      busy={busy}
      onClose={onClose}
      className={footer ? "flex flex-col overflow-hidden" : undefined}
    >
      <ModalHeader
        title={title}
        description={description}
        closeDisabled={busy}
      />
      <ModalBody
        className={footer ? "min-h-0 flex-1 overflow-y-auto" : undefined}
      >
        {children}
      </ModalBody>
      {footer}
    </Modal>
  )
}

export function RecordTable({
  headings,
  children,
  loading,
  empty,
  alignments,
  columnClassNames,
  tableClassName,
  responsive,
  emptyMessage = "No records to show.",
}: {
  headings: string[]
  children: ReactNode
  loading: boolean
  empty: boolean
  emptyMessage?: string
  alignments?: Record<string, "center" | "right">
  columnClassNames?: Record<string, string>
  tableClassName?: string
  responsive?: {
    label: string
    grid: string
    emptyMessage: string
    error: string
    retry: () => void
  }
}) {
  if (responsive)
    return (
      <ResponsiveDataTable label={responsive.label} aria-busy={loading}>
        <ResponsiveDataTableHeader
          className="@max-[900px]:sr-only"
          rowClassName={responsive.grid}
        >
          {headings.map((heading) => (
            <ResponsiveDataTableColumnHeader
              key={heading}
              className={cn(
                alignments?.[heading] === "right" && "text-right",
                alignments?.[heading] === "center" && "text-center",
              )}
            >
              {heading}
            </ResponsiveDataTableColumnHeader>
          ))}
        </ResponsiveDataTableHeader>
        <ResponsiveDataTableBody>
          {loading ? (
            <DataTableSkeletonRows
              label={responsive.label}
              rowClassName={cn(
                responsive.grid,
                staffTableRow,
                "border-b border-border px-4 py-3 last:border-b-0",
              )}
              cellClassNames={headings.map(() => "")}
              rows={3}
            />
          ) : responsive.error ? (
            <DataTableErrorRow
              message={responsive.error}
              onRetry={responsive.retry}
              colSpan={headings.length}
            />
          ) : empty ? (
            <DataTableEmptyRow colSpan={headings.length}>
              {responsive.emptyMessage}
            </DataTableEmptyRow>
          ) : (
            children
          )}
        </ResponsiveDataTableBody>
      </ResponsiveDataTable>
    )
  return (
    <Table
      className={cn(
        "[&_tbody_tr]:h-12 [&_tbody_td]:px-4 [&_tbody_td]:py-3",
        tableClassName,
      )}
      aria-busy={loading}
    >
      <TableHeader className="bg-[var(--portal-elevated,#e8eef2)]">
        <TableRow className="hover:bg-[var(--portal-hover,#e8eef2)]">
          {headings.map((heading) => (
            <TableHead
              key={heading}
              className={cn(
                alignments?.[heading] === "right"
                  ? "text-right"
                  : alignments?.[heading] === "center"
                    ? "text-center"
                    : undefined,
                columnClassNames?.[heading],
              )}
            >
              {heading}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      {loading ? (
        <TableSkeletonBody
          label={headings[0] ?? "payroll records"}
          columns={headings.length}
          rows={3}
        />
      ) : (
        <TableBody>
          {empty ? (
            <TableRow>
              <TableCell colSpan={headings.length} className="p-0">
                <div className="grid min-h-[170px] place-content-center p-6 text-center text-xs text-[color:var(--portal-muted-foreground,#7183a2)]">
                  <span role="status">{emptyMessage}</span>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            children
          )}
        </TableBody>
      )}
    </Table>
  )
}

export function PayrollPageSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return <section aria-label={title}>{children}</section>
}

export function Pages({
  result,
  label,
  onPageChange,
}: {
  result: Page<unknown> | null | undefined
  label: string
  onPageChange: (page: number) => void
}) {
  if (!result) return null
  const { page, pageSize, total } = result
  return (
    <TablePaginationFooter
      {...pageRange(page, pageSize, total)}
      page={page}
      total={total}
      totalPages={Math.ceil(total / pageSize)}
      label={label}
      onPageChange={onPageChange}
    />
  )
}
