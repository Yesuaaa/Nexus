import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { formFieldClass } from "@/components/ui/form-control-styles"
import { Form } from "@/components/ui/form"
import { useRef, useState } from "react"
import { focusRing } from "@/components/layout/styles"
import {
  autoDepartmentColor,
  DepartmentColorPicker,
  getDepartmentColorValue,
  resolveDepartmentColor,
} from "@/components/ui/department-pill"
import { Pill } from "@/components/ui/pill"
import { RequiredMark } from "@/components/ui/required-mark"
import {
  SidePanel,
  SidePanelAlert,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  COMPANY_DEPARTMENT_PRESETS,
  createDepartment,
  listDepartments,
  listEligibleHeads,
  updateDepartment,
  type Department,
  type EligibleHead,
} from "../api/departments-api"
import type { DepartmentColor } from "../model/department-color"
import {
  validateDepartmentDraft,
  type DepartmentField,
} from "../model/department-validation"
import { errorMessage } from "@/lib/error-message"
import { changedFields, rebaseDraft } from "@/lib/form-changes"
import { isStaleRecordError, staleRecordMessage } from "@/lib/stale-record"
import { useAsyncResource } from "@/lib/use-async-resource"

const fieldIds: Record<DepartmentField, string> = {
  name: "dept-name",
  code: "dept-code",
  description: "dept-desc",
}

const fieldOrder: DepartmentField[] = ["name", "code", "description"]

const fieldClass = formFieldClass
const labelClass = "text-xs font-semibold"
const fieldErrorClass =
  "m-0 text-[11px] leading-4 text-[color:var(--portal-danger,#bc3649)]"
const inputClass = `w-full min-w-0 rounded-lg border border-[color:var(--portal-control-border,#d6dfec)] bg-background px-3 text-sm text-foreground placeholder:text-[color:var(--portal-muted-foreground,#9aa8bb)] ${focusRing}`

/** The form values of a saved department. */
function toDraft(department: Department) {
  return {
    name: department.name.trim(),
    code: department.code?.trim() ?? "",
    description: department.description?.trim() ?? "",
    headId: department.headId ?? "",
    color: getDepartmentColorValue(department),
  }
}

export function DepartmentFormPanel({
  department: openedDepartment,
  onClose,
  onSaved,
}: {
  department?: Department | null
  onClose: () => void
  onSaved: () => void
}) {
  const panel = useSidePanel(onClose)
  const [department, setDepartment] = useState(openedDepartment ?? null)
  const isEditing = Boolean(department)
  const [selectedPreset, setSelectedPreset] = useState<string>(
    department
      ? COMPANY_DEPARTMENT_PRESETS.some((p) => p.name === department.name)
        ? department.name
        : "CUSTOM"
      : "",
  )
  const [name, setName] = useState(department?.name ?? "")
  const [code, setCode] = useState(department?.code ?? "")
  const [description, setDescription] = useState(department?.description ?? "")
  const [headId, setHeadId] = useState(department?.headId ?? "")
  const [color, setColor] = useState<DepartmentColor>(
    department ? getDepartmentColorValue(department) : autoDepartmentColor(""),
  )
  // Once the user picks a color manually, stop following the name.
  const [colorTouched, setColorTouched] = useState(isEditing)
  const departmentId = department?.id ?? null
  // Scoped to this department (or to unassigned staff when creating), so the
  // picker only offers people the API will accept as head.
  const heads = useAsyncResource<EligibleHead[]>(
    (signal) => listEligibleHeads(departmentId, signal),
    [departmentId],
    { fallbackError: "Couldn't load the people who can head a department." },
  )
  // The current head stays selectable when the list fails to load.
  const currentHead = department?.head
  const eligibleHeads =
    currentHead && !heads.data?.some(({ id }) => id === currentHead.id)
      ? [currentHead, ...(heads.data ?? [])]
      : (heads.data ?? [])
  const loadingHeads = heads.loading
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [touched, setTouched] = useState<
    Partial<Record<DepartmentField, boolean>>
  >({})
  const [submitted, setSubmitted] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  // When editing, older values left as they are do not block other edits.
  const fieldErrors = validateDepartmentDraft(
    { name, code, description },
    department ? department.description : undefined,
    department ?? undefined,
  )

  function visibleError(field: DepartmentField): string | undefined {
    return touched[field] || submitted ? fieldErrors[field] : undefined
  }

  function markTouched(field: DepartmentField) {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }))
  }

  function syncColor(nextName: string) {
    if (!colorTouched) setColor(autoDepartmentColor(nextName))
  }

  function handlePresetChange(presetName: string) {
    setSelectedPreset(presetName)
    setTouched({})
    setSubmitted(false)
    setError("")
    if (!presetName || presetName === "CUSTOM") {
      setName("")
      setCode("")
      setDescription("")
      syncColor("")
      return
    }
    const matched = COMPANY_DEPARTMENT_PRESETS.find(
      (p) => p.name === presetName,
    )
    if (matched) {
      setName(matched.name)
      setCode(matched.code)
      setDescription(matched.description)
      syncColor(matched.name)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return
    setSubmitted(true)
    const firstInvalid = fieldOrder.find((field) => fieldErrors[field])
    if (firstInvalid) {
      setError("")
      formRef.current
        ?.querySelector<HTMLElement>(`#${fieldIds[firstInvalid]}`)
        ?.focus()
      return
    }

    const draft = {
      name: name.trim(),
      code: code.trim(),
      description: description.trim(),
      headId,
      color,
    }
    const changed = new Set(
      department ? changedFields(draft, toDraft(department)) : [],
    )
    if (department && changed.size === 0) {
      panel.close()
      return
    }

    try {
      setSubmitting(true)
      setError("")
      if (department) {
        // Only what changed here, so other people's edits are never undone.
        await updateDepartment(department.id, {
          ...(changed.has("name") ? { name: draft.name } : {}),
          ...(changed.has("color") ? { color } : {}),
          ...(changed.has("code") ? { code: draft.code || null } : {}),
          ...(changed.has("description")
            ? { description: draft.description || null }
            : {}),
          ...(changed.has("headId") ? { headId: headId || null } : {}),
          expectedUpdatedAt: department.updatedAt,
        })
      } else {
        await createDepartment({
          name: name.trim(),
          color,
          code: code.trim() || undefined,
          description: description.trim() || undefined,
          headId: headId || null,
        })
      }
      panel.close(onSaved)
    } catch (err: unknown) {
      if (department && isStaleRecordError(err))
        await loadLatest(department, draft, err)
      else setError(errorMessage(err, "Failed to save department"))
    } finally {
      setSubmitting(false)
    }
  }

  /** Someone else saved first: keep what was typed on top of their version. */
  async function loadLatest(
    opened: Department,
    draft: ReturnType<typeof toDraft>,
    reason: unknown,
  ) {
    try {
      const latest = (await listDepartments()).find(
        ({ id }) => id === opened.id,
      )
      if (!latest) throw reason
      const next = rebaseDraft(draft, toDraft(opened), toDraft(latest))
      setName(next.name)
      setCode(next.code)
      setDescription(next.description)
      setHeadId(next.headId)
      setColor(next.color)
      setDepartment(latest)
      setError(staleRecordMessage)
    } catch {
      setError(errorMessage(reason, "Failed to save department"))
    }
  }

  const previewColor = resolveDepartmentColor(color, name)

  return (
    <SidePanel
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      dismissible={false}
      busy={submitting}
    >
      <SidePanelHeader
        title={isEditing ? "Edit Department" : "Create Department"}
        description={
          isEditing
            ? "Update the department details and assigned head."
            : "Add a department and assign its head."
        }
        closeDisabled={submitting}
      />
      <Form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col"
      >
        <SidePanelBody>
          {error && <SidePanelAlert>{error}</SidePanelAlert>}
          <fieldset
            disabled={submitting}
            className="m-0 grid min-w-0 gap-4 border-0 p-0 disabled:opacity-60"
          >
            {!isEditing && (
              <div className={fieldClass}>
                <label className={labelClass} htmlFor="dept-preset">
                  Company Department Preset
                </label>
                <Select
                  value={selectedPreset}
                  onValueChange={handlePresetChange}
                  disabled={submitting}
                >
                  <SelectTrigger
                    id="dept-preset"
                    className={cn(inputClass, "h-10 shadow-none")}
                  >
                    <SelectValue placeholder="Select from Company Departments" />
                  </SelectTrigger>
                  <SelectContent
                    collisionPadding={24}
                    className="z-[120] border-[color:var(--portal-border,#cbd5e1)] bg-[var(--portal-elevated,white)] shadow-[0_12px_32px_rgb(20_45_97_/_13%)]"
                  >
                    {COMPANY_DEPARTMENT_PRESETS.map((preset) => (
                      <SelectItem key={preset.code} value={preset.name}>
                        {preset.name} ({preset.code})
                      </SelectItem>
                    ))}
                    <SelectItem value="CUSTOM">
                      Custom Department Name...
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className={fieldClass}>
              <label className={labelClass} htmlFor="dept-name">
                Department Name <RequiredMark />
              </label>
              <FormInput
                id="dept-name"
                autoFocus
                placeholder="e.g. Information Technology"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  syncColor(e.target.value)
                  if (selectedPreset !== "CUSTOM") setSelectedPreset("CUSTOM")
                }}
                onBlur={() => markTouched("name")}
                aria-invalid={Boolean(visibleError("name"))}
                aria-describedby={
                  visibleError("name") ? "dept-name-error" : undefined
                }
                required
              />
              {visibleError("name") && (
                <p
                  id="dept-name-error"
                  className={fieldErrorClass}
                  aria-live="polite"
                >
                  {visibleError("name")}
                </p>
              )}
            </div>

            <div className={fieldClass}>
              <label className={labelClass} htmlFor="dept-code">
                Department Code
              </label>
              <FormInput
                id="dept-code"
                placeholder="e.g. IT, HR, FIN"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onBlur={() => markTouched("code")}
                aria-invalid={Boolean(visibleError("code"))}
                aria-describedby={
                  visibleError("code") ? "dept-code-error" : undefined
                }
                maxLength={20}
              />
              {visibleError("code") && (
                <p
                  id="dept-code-error"
                  className={fieldErrorClass}
                  aria-live="polite"
                >
                  {visibleError("code")}
                </p>
              )}
            </div>

            {/* Color picker: directly below Department Code */}
            <div className={fieldClass}>
              <span className={labelClass}>Department Color</span>
              <DepartmentColorPicker
                value={color}
                onChange={(value) => {
                  setColor(value)
                  setColorTouched(true)
                }}
                disabled={submitting}
              />
              <div className="mt-1 flex items-center gap-2 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                <span>Table preview:</span>
                <Pill className={previewColor.pill}>
                  {name.trim() || "Department"}
                </Pill>
              </div>
            </div>

            <div className={fieldClass}>
              <label className={labelClass} htmlFor="dept-head">
                Department Head
              </label>
              {loadingHeads ? (
                <>
                  <span role="status" className="sr-only">
                    Loading eligible department heads…
                  </span>
                  <Skeleton className="h-10 w-full rounded-lg" />
                </>
              ) : (
                <Select
                  value={headId || "unassigned"}
                  onValueChange={(value) =>
                    setHeadId(value === "unassigned" ? "" : value)
                  }
                  disabled={submitting}
                >
                  <SelectTrigger
                    id="dept-head"
                    className={cn(inputClass, "h-10 shadow-none")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    collisionPadding={24}
                    className="z-[120] border-[color:var(--portal-border,#cbd5e1)] bg-[var(--portal-elevated,white)] shadow-[0_12px_32px_rgb(20_45_97_/_13%)]"
                  >
                    <SelectItem value="unassigned">
                      No Department Head Assigned
                    </SelectItem>
                    {eligibleHeads.map((head) => (
                      <SelectItem key={head.id} value={head.id}>
                        {head.fullName || head.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {heads.error && (
                <p className={fieldErrorClass} role="alert">
                  {heads.error}{" "}
                  <button
                    type="button"
                    className={`cursor-pointer rounded border-0 bg-transparent p-0 font-semibold text-[color:var(--portal-selected-text,#244993)] underline-offset-4 hover:underline ${focusRing}`}
                    onClick={heads.retry}
                  >
                    Retry
                  </button>
                </p>
              )}
            </div>

            <div className={fieldClass}>
              <label className={labelClass} htmlFor="dept-desc">
                Description
              </label>
              <FormTextarea
                id="dept-desc"
                placeholder="Briefly describe what this department manages..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={() => markTouched("description")}
                aria-invalid={Boolean(visibleError("description"))}
                aria-describedby={
                  visibleError("description") ? "dept-desc-error" : undefined
                }
              />
              {visibleError("description") && (
                <p
                  id="dept-desc-error"
                  className={fieldErrorClass}
                  aria-live="polite"
                >
                  {visibleError("description")}
                </p>
              )}
            </div>
          </fieldset>
        </SidePanelBody>
        <SidePanelFooter>
          <SidePanelButton
            variant="secondary"
            onClick={() => panel.close()}
            disabled={submitting}
          >
            Cancel
          </SidePanelButton>
          <SidePanelButton type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : isEditing
                ? "Update Department"
                : "Create Department"}
          </SidePanelButton>
        </SidePanelFooter>
      </Form>
    </SidePanel>
  )
}
