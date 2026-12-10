"use client"

import { useState } from "react"
import { UsersRound } from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Avatar } from "@/components/ui/avatar"
import { SearchField } from "@/components/ui/search-field"
import { cn } from "@/lib/utils"
import type { ServiceSpecialist } from "../api/services-api"
import { SpecialistProfileDialog } from "./specialist-profile-dialog"

export function ServiceSpecialistPreference({
  serviceId,
  specialists,
  loading,
  loadError,
  retry,
  value,
  submitting,
  onChange,
}: {
  serviceId: string
  specialists: ServiceSpecialist[]
  loading: boolean
  loadError: string
  retry: () => void
  value: string | null
  submitting: boolean
  onChange: (id: string | null) => void
}) {
  const [viewedSpecialist, setViewedSpecialist] =
    useState<ServiceSpecialist | null>(null)
  const [query, setQuery] = useState("")
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const filteredSpecialists = specialists.filter((specialist) =>
    `${specialist.fullName} ${specialist.position || ""}`
      .toLocaleLowerCase()
      .includes(normalizedQuery),
  )
  const optionClass =
    "flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors has-[:checked]:border-[color:var(--portal-ring,#294c96)] has-[:checked]:bg-[var(--portal-selected,#eef3ff)] motion-reduce:transition-none"

  return (
    <>
      <fieldset disabled={submitting} className="m-0 min-w-0 border-0 p-0">
        <legend className="sr-only">Specialist options</legend>
        <label
          className={cn(
            optionClass,
            "border-[color:var(--portal-border,#dce3ee)]",
          )}
        >
          <input
            type="radio"
            name="specialist"
            value="automatic"
            checked={value === null}
            onChange={() => onChange(null)}
            className={cn(
              "mt-1 size-4 shrink-0 accent-[var(--portal-brand,#294c96)]",
              focusRing,
            )}
          />
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--portal-brand,#294c96)] text-white">
            <UsersRound size={20} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold text-[color:var(--portal-selected-text,#243c69)]">
              Let the department assign a specialist
            </span>
            <span className="mt-1 block text-sm leading-6 text-[color:var(--portal-muted-foreground,#587095)]">
              No preference
            </span>
          </span>
        </label>
        {loading ? (
          <p
            role="status"
            className="mt-5 text-sm text-[color:var(--portal-muted-foreground,#587095)]"
          >
            Loading specialists…
          </p>
        ) : loadError ? (
          <div className="mt-5 rounded-xl border border-[color:var(--portal-danger-border,#efd1d9)] p-4">
            <Alert variant="text" className="text-sm leading-6">
              We couldn’t load the specialists. Try again, or let the department
              assign one.
            </Alert>
            <button
              type="button"
              onClick={retry}
              className={cn(
                "mt-2 min-h-10 cursor-pointer rounded-lg border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] px-4 text-sm font-semibold text-[color:var(--portal-selected-text,#294c96)]",
                focusRing,
              )}
            >
              Retry specialists
            </button>
          </div>
        ) : specialists.length === 0 ? (
          <p className="mt-5 rounded-xl bg-[var(--portal-elevated,#f5f8fd)] p-4 text-sm leading-6 text-[color:var(--portal-muted-foreground,#587095)]">
            No specialists are currently listed for this service. The Department
            Manager can assign a suitable staff member after reviewing your
            requirements.
          </p>
        ) : (
          <div className="@container mt-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="m-0 text-sm font-semibold text-[color:var(--portal-selected-text,#243c69)]">
                Or choose a specialist
              </p>
              <span className="text-xs text-[color:var(--portal-muted-foreground,#687e9e)]">
                {specialists.length}{" "}
                {specialists.length === 1 ? "specialist" : "specialists"}
              </span>
            </div>
            <SearchField
              label="Search specialists"
              placeholder="Search by name or role"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              // Enter would otherwise submit the booking form around this search.
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault()
              }}
              fullWidth
              containerClassName="mb-3 bg-[var(--portal-canvas,#f5f8fb)]"
            />
            {filteredSpecialists.length === 0 && (
              <p className="text-sm text-[color:var(--portal-muted-foreground,#587095)]">
                No specialists match your search.
              </p>
            )}
            <div className="grid gap-3 @min-[450px]:grid-cols-2 @min-[700px]:grid-cols-3">
              {filteredSpecialists.map((specialist) => (
                <div
                  key={specialist.id}
                  className="flex min-w-0 items-center overflow-hidden rounded-xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] has-[:checked]:border-[color:var(--portal-ring,#294c96)] has-[:checked]:bg-[var(--portal-selected,#eef3ff)]"
                >
                  <label
                    className={cn(
                      optionClass,
                      "min-w-0 flex-1 rounded-none border-0 p-3",
                    )}
                  >
                    <input
                      type="radio"
                      name="specialist"
                      value={specialist.id}
                      aria-label={`Prefer ${specialist.fullName}`}
                      checked={value === specialist.id}
                      onChange={() => onChange(specialist.id)}
                      className={cn(
                        "mt-1 size-4 shrink-0 accent-[var(--portal-brand,#294c96)]",
                        focusRing,
                      )}
                    />
                    <Avatar
                      name={specialist.fullName}
                      imageUrl={specialist.imageUrl}
                      className="size-10 text-xs font-bold"
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="block text-sm font-bold text-[color:var(--portal-selected-text,#243c69)]">
                        {specialist.fullName}
                      </span>
                      <span className="mt-1 block text-sm leading-6 text-[color:var(--portal-muted-foreground,#587095)]">
                        {specialist.position || "Specialist"}
                      </span>
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setViewedSpecialist(specialist)}
                    aria-label={`View profile for ${specialist.fullName}`}
                    className={cn(
                      "mr-1 ml-auto inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-lg px-2 text-xs font-semibold text-[color:var(--portal-selected-text,#294c96)] hover:bg-[var(--portal-selected,#eef3ff)] disabled:cursor-not-allowed disabled:opacity-50",
                      focusRing,
                    )}
                  >
                    View profile
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </fieldset>

      {viewedSpecialist && (
        <SpecialistProfileDialog
          serviceId={serviceId}
          specialist={viewedSpecialist}
          selected={value === viewedSpecialist.id}
          disabled={submitting}
          onChoose={(specialist) => onChange(specialist.id)}
          onClose={() => setViewedSpecialist(null)}
        />
      )}
    </>
  )
}
