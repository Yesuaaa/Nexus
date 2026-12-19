"use client"

import { TabsContent } from "@/components/ui/tabs"
import { AccordionSection } from "@/components/ui/simple-accordion"
import { useState, type FormEvent } from "react"
import { OverviewPanel } from "@/components/ui/overview-panel"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FormInput } from "@/components/ui/form-input"
import { Pill } from "@/components/ui/pill"
import { apiRequest } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"

type Profile = {
  id: string
  name: string
  eligibility: string
  legallyConfirmed: boolean
}
type Employee = { id: string; fullName: string; employeeId: string }
type Assignment = {
  employeeId: string
  effectiveFrom: string
  locationCode: string
  reason: string
  profile: Profile
}
type Revision = {
  id: string
  holidayId: string
  revision: number
  name: string
  holidayDate: string
  classification: string
  description: string
  scope: string
  locationCode: string
  source: string
  active: boolean
  reason: string
}
type Coverage = {
  id: string
  year: number
  locationCode: string
  source: string
}
type Eligibility = {
  profiles: Profile[]
  employees: Employee[]
  assignments: Assignment[]
}
type Holidays = { revisions: Revision[]; coverage: Coverage[] }
type Policy = { id: string; name: string; status: string }
const emptyHoliday = {
  holidayId: "",
  name: "",
  holidayDate: "",
  classification: "REGULAR",
  description: "",
  scope: "NATIONAL",
  locationCode: "PH",
  source: "",
  active: true,
  reason: "",
}
const control =
  "w-full rounded-md border border-[color:var(--portal-border,#dfe6f0)] bg-[var(--portal-elevated,#fff)] px-3 py-2 text-sm"
const label = "grid gap-1 text-sm"

export function WorkClassificationSettings({
  canManage,
}: {
  canManage: boolean
}) {
  const resource = useAsyncResource(async (signal) => {
    const [eligibility, holidays, policies] = await Promise.all([
      apiRequest<Eligibility>("/api/payroll/settings/eligibility", { signal }),
      apiRequest<Holidays>("/api/payroll/settings/holidays", { signal }),
      apiRequest<{ rows: Policy[] }>("/api/payroll/settings/premium-policies", {
        signal,
      }),
    ])
    return {
      eligibility,
      holidays,
      policies: policies.rows.filter((row) => row.status === "ACTIVE"),
    }
  }, [])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [profile, setProfile] = useState({
    name: "",
    eligibility: "UNCONFIRMED",
    legallyConfirmed: false,
    legalReference: "",
    policyId: "",
    reason: "",
  })
  const [assignment, setAssignment] = useState({
    employeeId: "",
    profileId: "",
    locationCode: "PH",
    effectiveFrom: "",
    reason: "",
  })
  const [holiday, setHoliday] = useState(emptyHoliday)
  const [coverage, setCoverage] = useState({
    year: new Date().getFullYear(),
    locationCode: "PH",
    source: "",
  })
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [search, setSearch] = useState("")
  const [classification, setClassification] = useState("")
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  async function save(
    event: FormEvent,
    path: string,
    payload: unknown,
    reset: () => void,
  ) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError("")
    try {
      await apiRequest(path, { method: "POST", body: JSON.stringify(payload) })
      reset()
      resource.retry()
    } catch (cause) {
      setError(errorMessage(cause, "Unable to save changes."))
    } finally {
      setBusy(false)
    }
  }
  const latest = new Map<string, Revision>()
  for (const row of resource.data?.holidays.revisions ?? [])
    if (!latest.has(row.holidayId)) latest.set(row.holidayId, row)
  const rows = [...latest.values()].filter(
    (row) =>
      row.holidayDate.slice(0, 4) === year &&
      (!classification || row.classification === classification) &&
      row.name.toLowerCase().includes(search.toLowerCase()),
  )
  return (
    <>
      <TabsContent
        value="eligibility"
        forceMount
        className="mt-4 grid gap-4 data-[state=inactive]:hidden"
      >
        {resource.loading && <p>Loading classification settings…</p>}
        {resource.error && <Alert>{resource.error}</Alert>}
        {error && <Alert role="alert">{error}</Alert>}
        <OverviewPanel
          variant="compact"
          title="Employee eligibility"
          description="Assignments use effective dates. Employees without a confirmed determination require review."
        >
          <div className="grid gap-3">
            {resource.data?.eligibility.employees.map((employee) => {
              const current = resource.data?.eligibility.assignments.find(
                (row) =>
                  row.employeeId === employee.id &&
                  row.effectiveFrom.slice(0, 10) <= today,
              )
              return (
                <div
                  key={employee.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--portal-border,#dfe6f0)] py-2"
                >
                  <span>
                    {employee.fullName} · {employee.employeeId}
                  </span>
                  <Pill
                    tone={
                      current?.profile.legallyConfirmed ? "success" : "warning"
                    }
                  >
                    {current
                      ? `${current.profile.name} · ${current.profile.legallyConfirmed ? current.profile.eligibility : "Review required"}`
                      : "Review required"}
                  </Pill>
                </div>
              )
            })}
          </div>
          {canManage && (
            <form
              className="mt-5 grid gap-3"
              onSubmit={(e) =>
                save(
                  e,
                  "/api/payroll/settings/eligibility/profiles",
                  profile,
                  () =>
                    setProfile({
                      name: "",
                      eligibility: "UNCONFIRMED",
                      legallyConfirmed: false,
                      legalReference: "",
                      policyId: "",
                      reason: "",
                    }),
                )
              }
            >
              <h3 className="font-medium">Create eligibility profile</h3>
              <label className={label}>
                Profile name
                <FormInput
                  required
                  value={profile.name}
                  onChange={(e) =>
                    setProfile({ ...profile, name: e.target.value })
                  }
                />
              </label>
              <label className={label}>
                Determination
                <select
                  className={control}
                  value={profile.eligibility}
                  onChange={(e) =>
                    setProfile({ ...profile, eligibility: e.target.value })
                  }
                >
                  <option value="UNCONFIRMED">Unconfirmed</option>
                  <option value="ELIGIBLE">Eligible</option>
                  <option value="INELIGIBLE">Ineligible</option>
                </select>
              </label>
              <label className={label}>
                Applicable active premium policy
                <select
                  className={control}
                  value={profile.policyId}
                  onChange={(e) =>
                    setProfile({ ...profile, policyId: e.target.value })
                  }
                >
                  <option value="">Not selected</option>
                  {resource.data?.policies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Legal reference
                <FormInput
                  value={profile.legalReference}
                  onChange={(e) =>
                    setProfile({ ...profile, legalReference: e.target.value })
                  }
                />
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={profile.legallyConfirmed}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      legallyConfirmed: e.target.checked,
                    })
                  }
                />
                Legally confirmed by an authorized administrator
              </label>
              <label className={label}>
                Profile change reason
                <FormInput
                  required
                  value={profile.reason}
                  onChange={(e) =>
                    setProfile({ ...profile, reason: e.target.value })
                  }
                />
              </label>
              <Button disabled={busy} type="submit">
                Create profile
              </Button>
            </form>
          )}
          {canManage && (
            <form
              className="mt-6 grid gap-3"
              onSubmit={(e) =>
                save(
                  e,
                  `/api/payroll/settings/eligibility/employees/${encodeURIComponent(assignment.employeeId)}`,
                  assignment,
                  () =>
                    setAssignment({
                      employeeId: "",
                      profileId: "",
                      locationCode: "PH",
                      effectiveFrom: "",
                      reason: "",
                    }),
                )
              }
            >
              <h3 className="font-medium">Assign profile</h3>
              <label className={label}>
                Employee
                <select
                  required
                  className={control}
                  value={assignment.employeeId}
                  onChange={(e) =>
                    setAssignment({ ...assignment, employeeId: e.target.value })
                  }
                >
                  <option value="">Select employee</option>
                  {resource.data?.eligibility.employees.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Profile
                <select
                  required
                  className={control}
                  value={assignment.profileId}
                  onChange={(e) =>
                    setAssignment({ ...assignment, profileId: e.target.value })
                  }
                >
                  <option value="">Select profile</option>
                  {resource.data?.eligibility.profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Work location code
                <FormInput
                  required
                  value={assignment.locationCode}
                  onChange={(e) =>
                    setAssignment({
                      ...assignment,
                      locationCode: e.target.value,
                    })
                  }
                />
              </label>
              <label className={label}>
                Assignment effective date
                <FormInput
                  required
                  type="date"
                  value={assignment.effectiveFrom}
                  onChange={(e) =>
                    setAssignment({
                      ...assignment,
                      effectiveFrom: e.target.value,
                    })
                  }
                />
              </label>
              <label className={label}>
                Assignment reason
                <FormInput
                  required
                  value={assignment.reason}
                  onChange={(e) =>
                    setAssignment({ ...assignment, reason: e.target.value })
                  }
                />
              </label>
              <Button disabled={busy} type="submit">
                Save assignment
              </Button>
            </form>
          )}
          <AccordionSection title="Assignment history" className="mt-5">
            {resource.data?.eligibility.assignments.map((row, index) => (
              <p className="text-sm" key={`${row.employeeId}-${index}`}>
                {
                  resource.data?.eligibility.employees.find(
                    (employee) => employee.id === row.employeeId,
                  )?.fullName
                }{" "}
                · {row.effectiveFrom.slice(0, 10)} · {row.profile.name} ·{" "}
                {row.locationCode} · {row.reason}
              </p>
            ))}
          </AccordionSection>
        </OverviewPanel>
      </TabsContent>
      <TabsContent
        value="holidays"
        forceMount
        className="mt-4 grid gap-4 data-[state=inactive]:hidden"
      >
        {resource.loading && <p>Loading classification settings…</p>}
        {resource.error && <Alert>{resource.error}</Alert>}
        {error && <Alert role="alert">{error}</Alert>}
        <OverviewPanel
          variant="compact"
          title="Holiday calendar"
          description="Confirm coverage separately for each location and year. No holidays are preloaded."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={label}>
              Year
              <FormInput
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </label>
            <label className={label}>
              Search
              <FormInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label className={label}>
              Classification
              <select
                className={control}
                value={classification}
                onChange={(e) => setClassification(e.target.value)}
              >
                <option value="">All</option>
                {[
                  "REGULAR",
                  "SPECIAL_NON_WORKING",
                  "SPECIAL_WORKING",
                  "DOUBLE_REGULAR",
                  "OTHER",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          {rows.map((row) => (
            <div
              key={row.id}
              className="mt-3 flex flex-wrap items-center gap-3 border-b border-[color:var(--portal-border,#dfe6f0)] py-2"
            >
              <span>
                {row.holidayDate.slice(0, 10)} · {row.name} ·{" "}
                {row.classification.replaceAll("_", " ")} · {row.locationCode}
              </span>
              <Pill tone={row.active ? "success" : "neutral"}>
                {row.active ? "Active" : "Inactive"}
              </Pill>
              {canManage && (
                <Button
                  type="button"
                  onClick={() =>
                    setHoliday({
                      ...row,
                      holidayDate: row.holidayDate.slice(0, 10),
                    })
                  }
                >
                  Revise
                </Button>
              )}
            </div>
          ))}
          {canManage && (
            <form
              className="mt-5 grid gap-3"
              onSubmit={(e) =>
                save(e, "/api/payroll/settings/holidays", holiday, () =>
                  setHoliday(emptyHoliday),
                )
              }
            >
              <h3 className="font-medium">
                {holiday.holidayId ? "Revise holiday" : "Add holiday"}
              </h3>
              <label className={label}>
                Name
                <FormInput
                  required
                  value={holiday.name}
                  onChange={(e) =>
                    setHoliday({ ...holiday, name: e.target.value })
                  }
                />
              </label>
              <label className={label}>
                Date
                <FormInput
                  required
                  type="date"
                  value={holiday.holidayDate}
                  onChange={(e) =>
                    setHoliday({ ...holiday, holidayDate: e.target.value })
                  }
                />
              </label>
              <label className={label}>
                Classification
                <select
                  className={control}
                  value={holiday.classification}
                  onChange={(e) =>
                    setHoliday({ ...holiday, classification: e.target.value })
                  }
                >
                  {[
                    "REGULAR",
                    "SPECIAL_NON_WORKING",
                    "SPECIAL_WORKING",
                    "DOUBLE_REGULAR",
                    "OTHER",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Scope
                <select
                  className={control}
                  value={holiday.scope}
                  onChange={(e) =>
                    setHoliday({ ...holiday, scope: e.target.value })
                  }
                >
                  {["NATIONAL", "REGIONAL", "LOCAL", "COMPANY"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {(
                ["locationCode", "source", "description", "reason"] as const
              ).map((key) => (
                <label className={label} key={key}>
                  {
                    {
                      locationCode: "Location code",
                      source: "Official source",
                      description: "Description",
                      reason: "Holiday change reason",
                    }[key]
                  }
                  <FormInput
                    required={key !== "description"}
                    value={holiday[key]}
                    onChange={(e) =>
                      setHoliday({ ...holiday, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={holiday.active}
                  onChange={(e) =>
                    setHoliday({ ...holiday, active: e.target.checked })
                  }
                />
                Active
              </label>
              <Button disabled={busy} type="submit">
                Save holiday
              </Button>
            </form>
          )}
          <AccordionSection title="Holiday history" className="mt-5">
            {resource.data?.holidays.revisions.map((row) => (
              <p className="text-sm" key={row.id}>
                {row.name} · revision {row.revision} ·{" "}
                {row.holidayDate.slice(0, 10)} ·{" "}
                {row.active ? "Active" : "Inactive"} · {row.reason}
              </p>
            ))}
          </AccordionSection>
          {canManage && (
            <form
              className="mt-5 grid gap-3"
              onSubmit={(e) =>
                save(
                  e,
                  "/api/payroll/settings/holidays/coverage",
                  coverage,
                  () =>
                    setCoverage({
                      year: new Date().getFullYear(),
                      locationCode: "PH",
                      source: "",
                    }),
                )
              }
            >
              <h3 className="font-medium">Confirm calendar coverage</h3>
              <label className={label}>
                Year
                <FormInput
                  required
                  type="number"
                  value={coverage.year}
                  onChange={(e) =>
                    setCoverage({ ...coverage, year: Number(e.target.value) })
                  }
                />
              </label>
              <label className={label}>
                Location code
                <FormInput
                  required
                  value={coverage.locationCode}
                  onChange={(e) =>
                    setCoverage({ ...coverage, locationCode: e.target.value })
                  }
                />
              </label>
              <label className={label}>
                Coverage source
                <FormInput
                  required
                  value={coverage.source}
                  onChange={(e) =>
                    setCoverage({ ...coverage, source: e.target.value })
                  }
                />
              </label>
              <Button disabled={busy} type="submit">
                Confirm coverage
              </Button>
            </form>
          )}
          <AccordionSection title="Confirmed coverage" className="mt-5">
            {resource.data?.holidays.coverage.map((row) => (
              <p key={row.id} className="text-sm">
                {row.year} · {row.locationCode} · {row.source}
              </p>
            ))}
          </AccordionSection>
        </OverviewPanel>
      </TabsContent>
    </>
  )
}
