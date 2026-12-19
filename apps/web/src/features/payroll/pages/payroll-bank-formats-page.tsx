"use client"

import { useState } from "react"
import { Eye, Plus } from "lucide-react"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { EmptyState } from "@/components/ui/empty-state"
import { Pill } from "@/components/ui/pill"
import { Form } from "@/components/ui/form"
import {
  DetailItem,
  DetailList,
  SidePanel,
  SidePanelFieldset,
  SidePanelHeader,
  SidePanelSection,
  SidePanelBody,
  SidePanelFooter,
  SidePanelButton,
} from "@/components/ui/side-panel"
import { FormInput } from "@/components/ui/form-input"
import { apiRequest } from "@/features/auth/api/auth-api"
import {
  canManagePayroll,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { errorMessage } from "@/lib/error-message"
import { formatDateTime } from "@/lib/format"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  bankFormatsPath,
  genericBankFormat,
  postBankFile,
  type BankFormat,
  type Column,
  type FormatDraft,
} from "../api/payroll-bank-files-api"
import { BankFormatSelect } from "../components/payroll-bank-format-select"
import { BankResponseFormats } from "../components/payroll-bank-response-import"

const fields = [
  ["accountNumber", "Account number"],
  ["accountHolder", "Account holder"],
  ["amount", "Amount"],
  ["currency", "Currency"],
  ["instructionReference", "Instruction reference"],
  ["batchReference", "Payroll reference"],
  ["preparedDate", "Prepared date"],
  ["employeeReference", "Employee reference"],
  ["static", "Static value"],
] as const
const defaultDraft: FormatDraft = {
  institution: "",
  name: "",
  description: "",
  currency: "PHP",
  configuration: {
    delimiter: ",",
    header: true,
    bom: false,
    lineEnding: "CRLF",
    dateFormat: "YYYY-MM-DD",
    amountFormat: "DECIMAL_2",
    columns: fields
      .filter(([field], index) => index < 3 || field === "instructionReference")
      .map(([field, header]) => ({ field, header, required: true })),
  },
}

function FormatEditor({
  initial,
  busy,
  title,
  error,
  onClose,
  onSave,
}: {
  initial: FormatDraft
  busy: boolean
  title: string
  error: string
  onClose: () => void
  onSave: (draft: FormatDraft) => void
}) {
  const [draft, setDraft] = useState(initial)
  const config = draft.configuration
  const configure = (change: Partial<typeof config>) =>
    setDraft((current) => ({
      ...current,
      configuration: { ...current.configuration, ...change },
    }))
  function updateColumn(index: number, update: Partial<Column>) {
    configure({
      columns: config.columns.map((column, row) =>
        row === index ? { ...column, ...update } : column,
      ),
    })
  }
  function move(index: number, offset: number) {
    const columns = [...config.columns]
    const [column] = columns.splice(index, 1)
    if (column) columns.splice(index + offset, 0, column)
    configure({ columns })
  }
  return (
    <SidePanel
      open
      readable
      layout="responsive"
      dismissible={false}
      busy={busy}
      onOpenChange={(open) => !open && onClose()}
    >
      <SidePanelHeader
        title={title}
        description={genericBankFormat}
        closeDisabled={busy}
      />
      <Form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          onSave(draft)
        }}
      >
        <SidePanelBody>
          {error && <Alert role="alert">{error}</Alert>}
          <fieldset
            disabled={busy}
            className="m-0 grid min-w-0 gap-4 border-0 p-0"
          >
            <SidePanelFieldset title="File settings">
              {(
                [
                  ["institution", "Institution"],
                  ["name", "Profile name"],
                  ["description", "Description"],
                  ["currency", "Currency"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="grid gap-1 text-sm">
                  {label}
                  <FormInput
                    value={draft[key]}
                    required={key !== "description"}
                    maxLength={
                      key === "currency" ? 3 : key === "description" ? 500 : 100
                    }
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        [key]:
                          key === "currency"
                            ? event.target.value.toUpperCase()
                            : event.target.value,
                      })
                    }
                  />
                </label>
              ))}
              <BankFormatSelect
                label="Delimiter"
                value={config.delimiter}
                onChange={(delimiter) => configure({ delimiter })}
                options={[
                  [",", "Comma"],
                  [";", "Semicolon"],
                  ["|", "Pipe"],
                  ["\t", "Tab"],
                ]}
              />
              <BankFormatSelect
                label="Line endings"
                value={config.lineEnding}
                onChange={(lineEnding) => configure({ lineEnding })}
                options={[
                  ["CRLF", "CRLF"],
                  ["LF", "LF"],
                ]}
              />
              <BankFormatSelect
                label="Date format"
                value={config.dateFormat}
                onChange={(dateFormat) => configure({ dateFormat })}
                options={[
                  ["YYYY-MM-DD", "YYYY-MM-DD"],
                  ["YYYYMMDD", "YYYYMMDD"],
                  ["DD/MM/YYYY", "DD/MM/YYYY"],
                ]}
              />
              <BankFormatSelect
                label="Amount format"
                value={config.amountFormat}
                onChange={(amountFormat) => configure({ amountFormat })}
                options={[
                  ["DECIMAL_2", "Decimal, two places"],
                  ["MINOR_UNITS", "Minor units"],
                ]}
              />
            </SidePanelFieldset>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-2">
                <Checkbox
                  checked={config.header}
                  onChange={(event) =>
                    configure({ header: event.target.checked })
                  }
                />{" "}
                Include header row
              </label>
              <label className="inline-flex items-center gap-2">
                <Checkbox
                  checked={config.bom}
                  onChange={(event) => configure({ bom: event.target.checked })}
                />{" "}
                Include UTF-8 BOM
              </label>
            </div>
            <h3 className="m-0 text-sm font-semibold">Columns</h3>
            {config.columns.map((column, index) => (
              <div
                key={index}
                className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-2"
              >
                <BankFormatSelect
                  label={`Column ${index + 1} mapping`}
                  value={column.field}
                  options={fields}
                  onChange={(field) => updateColumn(index, { field })}
                />
                <label className="grid gap-1 text-sm">
                  Header
                  <FormInput
                    value={column.header}
                    maxLength={80}
                    required={config.header}
                    onChange={(event) =>
                      updateColumn(index, { header: event.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  Maximum length
                  <FormInput
                    type="number"
                    min={1}
                    max={240}
                    value={column.maxLength ?? ""}
                    onChange={(event) =>
                      updateColumn(index, {
                        maxLength: event.target.value
                          ? event.target.valueAsNumber
                          : undefined,
                      })
                    }
                  />
                </label>
                {column.field === "static" && (
                  <label className="grid gap-1 text-sm">
                    Static value
                    <FormInput
                      value={column.value ?? ""}
                      maxLength={240}
                      onChange={(event) =>
                        updateColumn(index, { value: event.target.value })
                      }
                    />
                  </label>
                )}
                <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                  <label className="mr-auto inline-flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={column.required}
                      onChange={(event) =>
                        updateColumn(index, { required: event.target.checked })
                      }
                    />{" "}
                    Required
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!index}
                    onClick={() => move(index, -1)}
                  >
                    Move up
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={index === config.columns.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    Move down
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={config.columns.length <= 3}
                    onClick={() =>
                      configure({
                        columns: config.columns.filter(
                          (_, row) => row !== index,
                        ),
                      })
                    }
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
            <div className="flex">
              <Button
                type="button"
                variant="outline"
                disabled={config.columns.length >= 30}
                onClick={() =>
                  configure({
                    columns: [
                      ...config.columns,
                      {
                        field: "static",
                        header: "",
                        required: false,
                        value: "",
                      },
                    ],
                  })
                }
              >
                Add column
              </Button>
            </div>
          </fieldset>
        </SidePanelBody>
        <SidePanelFooter>
          <SidePanelButton
            variant="secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </SidePanelButton>
          <SidePanelButton type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save draft"}
          </SidePanelButton>
        </SidePanelFooter>
      </Form>
    </SidePanel>
  )
}

export function PayrollBankFormatsPage() {
  const account = usePortalAccount()
  const manage =
    canManagePayroll(account) &&
    canUseAdminPage(account, "payroll-disbursements", "edit")
  const profiles = useAsyncResource(
    (signal) => apiRequest<BankFormat[]>(bankFormatsPath, { signal }),
    [],
  )
  const [editor, setEditor] = useState<{
    profileId?: string
    draft: FormatDraft
  } | null>(null)
  const [historyId, setHistoryId] = useState<string | null>(null)
  const profile = profiles.data?.find((entry) => entry.id === historyId)
  const latest = profile?.versions[0]
  const [retireId, setRetireId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  async function action(url: string, body?: object) {
    setError("")
    setBusy(true)
    try {
      await postBankFile(url, body)
      setEditor(null)
      setRetireId(null)
      profiles.retry()
    } catch (reason) {
      setError(errorMessage(reason, "The bank format could not be saved."))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main
      className={`${contentClass} min-w-0 p-[clamp(16px,2.1vw,32px)]`}
      aria-labelledby="bank-formats-heading"
    >
      <PageHeader
        headingId="bank-formats-heading"
        title="Bank Formats"
        description={genericBankFormat}
        actions={
          manage ? (
            <PageHeaderButton
              type="button"
              disabled={busy}
              onClick={() => {
                setError("")
                setEditor({ draft: defaultDraft })
              }}
            >
              <Plus size={16} aria-hidden="true" />
              New bank format
            </PageHeaderButton>
          ) : (
            <Pill tone="neutral">Read only</Pill>
          )
        }
      />
      <section
        className="mt-[18px] grid min-w-0 gap-4 max-[767px]:mt-[14px]"
        aria-label="Bank format profiles"
      >
        {(profiles.error || (!editor && !retireId && !profile && error)) && (
          <Alert role="alert">{profiles.error || error}</Alert>
        )}
        {profiles.loading && !profiles.data && (
          <EmptyState role="status" title="Loading bank formats…" />
        )}
        {!profiles.loading && !profiles.error && !profiles.data?.length && (
          <EmptyState title="No bank formats yet." />
        )}
        {Boolean(profiles.data?.length) && (
          <Table density="directory" className="min-w-[800px]">
            <TableHeader tinted>
              <TableRow>
                {[
                  "Institution",
                  "Profile",
                  "Format",
                  "Currency",
                  "Active version",
                  "Status",
                  "Last updated",
                  "History",
                ].map((label) => (
                  <TableHead key={label} scope="col">
                    {label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {profiles.data?.map((profile) => {
                const active = profile.versions.find(
                  (version) => version.active,
                )
                const latest = profile.versions[0]
                if (!latest) return null
                const displayed = active ?? latest
                return (
                  <TableRow key={profile.id} className="align-top">
                    {[
                      displayed.institution,
                      displayed.name,
                      "CSV · UTF-8",
                      displayed.currency,
                      active ? `v${active.version}` : "—",
                      <Pill
                        tone={
                          profile.retiredAt
                            ? "neutral"
                            : active
                              ? "success"
                              : "warning"
                        }
                      >
                        {profile.retiredAt
                          ? "Retired"
                          : active
                            ? "Active"
                            : "Draft"}
                      </Pill>,
                      formatDateTime(
                        profile.retiredAt ??
                          (active?.activatedAt &&
                          active.activatedAt > latest.createdAt
                            ? active.activatedAt
                            : latest.createdAt),
                        "Asia/Manila",
                      ),
                    ].map((cell, index) => (
                      <TableCell key={index}>{cell}</TableCell>
                    ))}
                    <TableCell>
                      <Button
                        variant="rowAction"
                        size={null}
                        aria-label={`View versions for ${displayed.name}`}
                        onClick={() => {
                          setError("")
                          setHistoryId(profile.id)
                        }}
                      >
                        <Eye size={15} aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>
      {profile && latest && (
        <SidePanel
          open
          readable
          layout="responsive"
          busy={busy}
          onOpenChange={(open) => !open && setHistoryId(null)}
        >
          <SidePanelHeader
            title={latest.name}
            description={latest.institution}
            closeDisabled={busy}
          />
          <SidePanelBody>
            {error && <Alert role="alert">{error}</Alert>}
            <SidePanelSection
              title="Format versions"
              action={
                <BankResponseFormats profileId={profile.id} manage={manage} />
              }
            >
              <ul className="m-0 grid list-none gap-3 p-0">
                {profile.versions.map((version) => (
                  <li
                    key={version.id}
                    className="grid gap-2 rounded-lg border border-border p-3 text-sm [&>p]:m-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="m-0 text-sm font-semibold">
                        Version {version.version}
                      </h4>
                      <Pill
                        tone={
                          version.active
                            ? "success"
                            : version.activatedAt
                              ? "neutral"
                              : "warning"
                        }
                      >
                        {version.active
                          ? "Active"
                          : version.activatedAt
                            ? "Archived"
                            : "Draft"}
                      </Pill>
                    </div>
                    <DetailList layout="rows">
                      <DetailItem label="Profile">{version.name}</DetailItem>
                      {version.description && (
                        <DetailItem label="Description">
                          {version.description}
                        </DetailItem>
                      )}
                      <DetailItem label="Created">
                        {formatDateTime(version.createdAt, "Asia/Manila")} by{" "}
                        {version.createdBy}
                      </DetailItem>
                      {version.activatedAt && (
                        <DetailItem label="Activated">
                          {formatDateTime(version.activatedAt, "Asia/Manila")}{" "}
                          by {version.activatedBy}
                        </DetailItem>
                      )}
                      <DetailItem label="Columns">
                        {version.configuration.columns
                          .map(({ header, field }) => header || field)
                          .join(", ")}
                      </DetailItem>
                    </DetailList>
                    {manage && !profile.retiredAt && !version.activatedAt && (
                      <Button
                        variant="outline"
                        className="justify-self-start"
                        disabled={busy}
                        onClick={() =>
                          void action(
                            `${bankFormatsPath}/${profile.id}/versions/${version.id}/activate`,
                          )
                        }
                      >
                        Activate
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {manage && !profile.retiredAt && (
                <div className="mt-3 flex gap-2">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setError("")
                      setHistoryId(null)
                      setEditor({
                        profileId: profile.id,
                        draft: latest,
                      })
                    }}
                  >
                    New version
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setError("")
                      setHistoryId(null)
                      setRetireId(profile.id)
                    }}
                  >
                    Retire
                  </Button>
                </div>
              )}
            </SidePanelSection>
          </SidePanelBody>
          <SidePanelFooter>
            <SidePanelButton
              variant="secondary"
              disabled={busy}
              onClick={() => setHistoryId(null)}
            >
              Done
            </SidePanelButton>
          </SidePanelFooter>
        </SidePanel>
      )}
      {editor && (
        <FormatEditor
          initial={editor.draft}
          busy={busy}
          title={editor.profileId ? "New format version" : "New bank format"}
          error={error}
          onClose={() => setEditor(null)}
          onSave={(draft) =>
            void action(
              editor.profileId
                ? `${bankFormatsPath}/${editor.profileId}/versions`
                : bankFormatsPath,
              draft,
            )
          }
        />
      )}
      <Dialog
        open={Boolean(retireId)}
        onOpenChange={(open) => {
          if (!open && !busy) setRetireId(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Retire bank format?</DialogTitle>
            <DialogDescription>
              Existing exports will stay available in export history.
            </DialogDescription>
          </DialogHeader>
          {error && <Alert role="alert">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setRetireId(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void action(`${bankFormatsPath}/${retireId}/retire`)
              }
            >
              Retire format
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  )
}
