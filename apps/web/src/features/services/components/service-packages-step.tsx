"use client"

import { useEffect, useRef } from "react"
import { ArrowRight, Check, MessagesSquare, Minus, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import { cn } from "@/lib/utils"
import {
  bookingUnavailableMessage,
  type ClientService,
} from "../api/client-services-api"
import { getServicePricingOptions } from "../model/service-pricing"
import { ServicePackageFeatures } from "./service-package-features"
import { ServicePackageCard } from "./service-package-card"

export function ServicePackagesStep({
  service,
  selectedId,
  onSelect,
  onContinue,
}: {
  service: ClientService
  selectedId: string | null
  onSelect: (id: string) => void
  onContinue: () => void
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const options = getServicePricingOptions(service)
  const hasPackages = service.packages.some((item) => item.isActive)
  const singleId = options.length === 1 ? options[0].id : null
  const selected = options.find((option) => option.id === selectedId)
  const comparisonFeatures = Array.from(
    new Map(
      options.flatMap((option) =>
        option.includedFeatures.map(
          (feature) => [feature.trim().toLocaleLowerCase(), feature] as const,
        ),
      ),
    ).values(),
  )
  const departments = service.departments
    .map((department) => department.name)
    .join(" · ")

  useEffect(() => {
    headingRef.current?.focus()
  }, [])
  useEffect(() => {
    if (singleId && selectedId !== singleId) onSelect(singleId)
  }, [singleId, selectedId, onSelect])

  return (
    <section
      className="mt-5 min-[901px]:flex min-[901px]:flex-1 min-[901px]:flex-col"
      aria-labelledby="service-packages-title"
    >
      <div
        className={cn(
          "grid grid-cols-[minmax(0,3fr)_minmax(0,1fr)] items-stretch gap-5 max-[900px]:grid-cols-1",
          "min-[901px]:flex-1",
        )}
      >
        <div className="@container flex min-w-0 flex-col">
          <fieldset className="min-w-0 flex-1 border-0 p-0">
            <legend className="sr-only">Packages &amp; pricing</legend>
            <div
              className={cn(
                "grid gap-3",
                hasPackages &&
                  "@min-[400px]:grid-cols-2 @min-[540px]:grid-cols-3",
                "h-full gap-0.5",
              )}
            >
              {options.map((option) => {
                const isSelected = option.id === selectedId
                return (
                  <ServicePackageCard
                    key={option.id}
                    variant="comparison"
                    title={option.name}
                    titleId={`package-${option.id}-name`}
                    description={option.description || service.description}
                    selected={isSelected}
                    featured={isSelected}
                    className={cn(
                      "min-h-[420px] first:rounded-l-2xl last:rounded-r-2xl",
                      singleId &&
                        hasPackages &&
                        "@min-[540px]:first:rounded-l-none",
                    )}
                    badges={
                      option.isRecommended ? (
                        <Pill
                          tone="info"
                          className={
                            !isSelected
                              ? "bg-[var(--portal-brand,#294c96)] text-white"
                              : undefined
                          }
                        >
                          Recommended
                        </Pill>
                      ) : null
                    }
                  >
                    <>
                      <div
                        id={`package-${option.id}-price`}
                        className="mt-5 min-h-[50px]"
                      >
                        <p
                          className={cn(
                            "m-0 text-[clamp(24px,2.5vw,36px)] leading-tight font-bold tracking-[-0.04em] [overflow-wrap:anywhere]",
                            isSelected
                              ? "text-white"
                              : "text-[color:var(--portal-foreground,#101d35)]",
                          )}
                        >
                          {option.price.label === "Custom quotation" ? (
                            <>
                              Custom
                              <span
                                className={cn(
                                  "ml-1 text-[11px] font-semibold tracking-normal",
                                  isSelected
                                    ? "text-white/90"
                                    : "text-[color:var(--portal-muted-foreground,#526686)]",
                                )}
                              >
                                /quote
                              </span>
                            </>
                          ) : (
                            <>
                              {option.price.label === "Starting at" &&
                                "Starting at "}
                              {option.price.amount}{" "}
                              <span
                                className={cn(
                                  "text-xs font-medium tracking-normal",
                                  isSelected
                                    ? "text-white/85"
                                    : "text-[color:var(--portal-muted-foreground,#587095)]",
                                )}
                              >
                                {option.price.suffix}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "mt-3 min-h-[66px] border-l-2 pl-3",
                          isSelected ? "border-white/30" : "border-[#b4c5df]",
                        )}
                      >
                        {option.price.label === "Custom quotation" && (
                          <p
                            className={cn(
                              "m-0 text-[11px] font-semibold",
                              isSelected
                                ? "text-white"
                                : "text-[color:var(--portal-selected-text,#243c69)]",
                            )}
                          >
                            Priced to your requirements
                          </p>
                        )}
                        <p
                          className={cn(
                            "mt-1 mb-0 text-xs leading-5",
                            isSelected
                              ? "text-white/90"
                              : "text-[color:var(--portal-secondary-text,#405b80)]",
                          )}
                        >
                          {option.description || service.description}
                        </p>
                      </div>
                      <ServicePackageFeatures
                        features={option.includedFeatures}
                        variant="comparison"
                        onDark={isSelected}
                      />
                      <div className="mt-auto pt-6">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onSelect(option.id)}
                          aria-label={`Select ${option.name}`}
                          aria-pressed={isSelected}
                          aria-describedby={`package-${option.id}-price`}
                          className={cn(
                            "relative h-11 w-full justify-start rounded-full border-[#294c96] bg-[#294c96] pl-12 text-white hover:bg-[#203f80] hover:text-white",
                            isSelected &&
                              "border-white bg-white pl-4 pr-12 text-[#173d8d] hover:bg-[#edf2fc] hover:text-[#173d8d]",
                          )}
                        >
                          <span className="min-w-0 truncate">
                            {isSelected ? "Selected" : `Select ${option.name}`}
                          </span>
                          <span
                            className={cn(
                              "absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center transition-[left] duration-300 ease-in-out motion-reduce:transition-none",
                              isSelected ? "left-[calc(100%-36px)]" : "left-1",
                            )}
                            aria-hidden="true"
                          >
                            <span
                              className={cn(
                                "absolute grid size-8 place-items-center rounded-full bg-white text-[#294c96] transition-opacity duration-100 motion-reduce:transition-none",
                                isSelected &&
                                  "opacity-0 delay-200 motion-reduce:delay-0",
                              )}
                            >
                              <ArrowRight size={16} />
                            </span>
                            <Check
                              size={18}
                              className={cn(
                                "text-[#294c96] transition-opacity duration-100 motion-reduce:transition-none",
                                isSelected
                                  ? "opacity-100 delay-300 motion-reduce:delay-0"
                                  : "opacity-0",
                              )}
                            />
                          </span>
                        </Button>
                      </div>
                    </>
                  </ServicePackageCard>
                )
              })}
              {hasPackages &&
                options.length < 3 &&
                Array.from({ length: 3 - options.length }, (_, index) => (
                  <ServicePackageCard
                    key={`unavailable-${index}`}
                    variant="comparison"
                    description=""
                    className={cn(
                      "min-h-[320px] border border-dashed border-[color:var(--portal-border,#b8cbe6)] !bg-transparent last:rounded-r-2xl",
                      singleId &&
                        index === 0 &&
                        "@min-[540px]:-order-1 @min-[540px]:rounded-l-2xl",
                    )}
                  >
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-sm text-[color:var(--portal-muted-foreground,#526686)]">
                      <span className="grid size-9 place-items-center rounded-full bg-[var(--portal-selected,#e8eef9)] text-[color:var(--portal-selected-text,#294c96)]">
                        <Minus size={16} aria-hidden="true" />
                      </span>
                      <p className="m-0 font-semibold text-[color:var(--portal-foreground,#101d35)]">
                        Not offered
                      </p>
                      <p className="m-0">
                        This service only offers {options.length}{" "}
                        {options.length === 1 ? "package" : "packages"}.
                      </p>
                    </div>
                  </ServicePackageCard>
                ))}
            </div>
          </fieldset>
          {service.requiresConsultation && (
            <aside className="mt-5 flex gap-3 rounded-xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,#f5f8fd)] p-4">
              <MessagesSquare
                size={20}
                className="shrink-0 text-[color:var(--portal-selected-text,#294c96)]"
                aria-hidden="true"
              />
              <div>
                <p className="m-0 text-sm font-semibold text-[color:var(--portal-foreground,#243c69)]">
                  Consultation required
                </p>
                <p className="mt-1 mb-0 text-sm text-[color:var(--portal-muted-foreground,#587095)]">
                  {service.consultationNotes ||
                    "This service requires a consultation to confirm your needs and scope."}
                </p>
              </div>
            </aside>
          )}
        </div>
        <aside
          aria-label="Request summary"
          className={cn(
            "flex flex-col rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-5",
            "min-h-[420px]",
          )}
        >
          <h3 className="m-0 text-lg font-bold text-[color:var(--portal-foreground,#101d35)]">
            Request summary
          </h3>
          <dl className="mt-4 mb-5 grid text-sm">
            {[
              ["Service", service.name],
              ...(departments ? [["Department", departments]] : []),
              ["Package", selected?.name || "Choose a package"],
              [
                "Deliverables",
                selected
                  ? `${new Set(selected.includedFeatures.map((feature) => feature.trim().toLocaleLowerCase())).size} of ${comparisonFeatures.length}`
                  : "",
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="grid grid-cols-[minmax(90px,1fr)_minmax(0,1.5fr)] gap-3 border-b border-[color:var(--portal-border,#e3e9f2)] py-3"
              >
                <dt className="text-[color:var(--portal-muted-foreground,#587095)]">
                  {label}
                </dt>
                <dd className="m-0 text-right font-semibold text-[color:var(--portal-foreground,#101d35)] [overflow-wrap:anywhere]">
                  {label === "Service" ? (
                    <h2
                      ref={headingRef}
                      id="service-packages-title"
                      tabIndex={-1}
                      className="m-0 text-sm font-semibold outline-none"
                    >
                      {value}
                    </h2>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <div
            role="status"
            aria-atomic="true"
            className="flex gap-3 rounded-xl bg-[var(--portal-selected,#eff3fa)] p-4 text-[color:var(--portal-selected-text,#243c69)]"
          >
            <Tag
              size={20}
              className="mt-0.5 shrink-0 text-[color:var(--portal-selected-text,#294c96)]"
              aria-hidden="true"
            />
            <div>
              {selected ? (
                <>
                  <p className="m-0 font-bold">
                    {selected.price.label === "Custom quotation"
                      ? "Custom quotation"
                      : selected.price.label}
                  </p>
                  <p className="mt-1 mb-0 text-sm">
                    {selected.price.label === "Custom quotation" ? (
                      "Pricing will be confirmed after we review your project requirements."
                    ) : (
                      <>
                        {selected.price.label === "Starting at" &&
                          "Starting at "}
                        {selected.price.amount} {selected.price.suffix}
                      </>
                    )}
                  </p>
                </>
              ) : (
                <p className="m-0 text-sm">
                  Select a package to see your pricing summary.
                </p>
              )}
            </div>
          </div>
          <div className="mt-auto pt-6">
            <Button
              type="button"
              variant="brand"
              disabled={!selected || !service.bookingAvailable}
              aria-describedby="service-booking-next-step"
              onClick={onContinue}
              className="h-11 w-full rounded-full"
            >
              Continue to requirements{" "}
              <ArrowRight size={17} aria-hidden="true" />
            </Button>
            <p
              id="service-booking-next-step"
              className="mt-3 mb-0 text-center text-sm text-[color:var(--portal-muted-foreground,#587095)]"
            >
              {service.bookingAvailable
                ? "Next: Share your project requirements."
                : bookingUnavailableMessage}
            </p>
          </div>
        </aside>
      </div>
    </section>
  )
}
