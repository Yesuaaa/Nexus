"use client"

import "./public-services-page.css"
import Image from "next/image"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { SimpleAccordion } from "@/components/ui/simple-accordion"
import { SearchField } from "@/components/ui/search-field"
import { HistoryBackLink } from "@/components/ui/history-back-link"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { focusRing } from "@/components/layout/styles"
import { cn } from "@/lib/utils"
import { serviceIconOptions } from "@/features/services/components/service-icon"
import { ServiceCard } from "@/features/services/components/service-card"
import { ServicePagination } from "@/features/services/components/service-pagination"
import { ServicesHeroCopy } from "@/features/landing/components/services-hero-copy"
import { ServicesHeroBackLink } from "@/features/landing/components/services-hero-link"
import { PinnedHero } from "@/features/landing/components/landing-interactions"
import { buttonPrimaryClass } from "@/features/landing/components/public-button-styles"
import {
  ArrowUpRight,
  ChevronDown,
  Search,
  Sparkles,
  Check,
  Code2,
  Palette,
  Target,
  Megaphone,
  Video,
  Mail,
  Headphones,
} from "lucide-react"
import { useAsyncResource } from "@/lib/use-async-resource"
import { listPublicServices } from "../api/public-services-api"
import { lastPage, settleSearch } from "../model/catalog-search"
import { publicServicePath } from "../model/public-service-link"
import { priceLabel, type PublicService } from "../model/types"

const icons = {
  social: Megaphone,
  advertising: Target,
  business: Headphones,
  video: Video,
  code: Code2,
  search: Search,
  email: Mail,
  design: Palette,
  sparkles: Sparkles,
}

export function ServiceVisual({
  service,
  large = false,
  iconOnly = false,
}: {
  service: PublicService
  large?: boolean
  iconOnly?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const Icon = icons[service.iconKey as keyof typeof icons] ?? Sparkles

  return (
    <div
      className={
        large
          ? "public-services-detail-visual"
          : "public-services-service-visual"
      }
    >
      {service.imageUrl && !failed && !iconOnly ? (
        <Image
          src={service.imageUrl}
          alt={service.imageAltText || service.name}
          fill
          loading={large ? "eager" : undefined}
          sizes={
            large
              ? "(max-width: 760px) 100vw, 50vw"
              : "(max-width: 760px) 100vw, 33vw"
          }
          unoptimized
          onError={() => setFailed(true)}
          className="public-services-cover-image"
        />
      ) : (
        <Icon size={large ? 110 : 64} strokeWidth={1} aria-hidden="true" />
      )}
    </div>
  )
}

export function PublicState({
  message,
  loading,
  onRetry,
}: {
  message: string
  loading?: boolean
  onRetry?: () => void
}) {
  return (
    <div className="public-services-state" role={onRetry ? "alert" : "status"}>
      {loading && (
        <span className="public-services-loading-mark" aria-hidden="true" />
      )}
      <p>{message}</p>
      {onRetry && (
        <button
          type="button"
          className="public-services-secondary"
          onClick={onRetry}
        >
          Try again
        </button>
      )}
    </div>
  )
}

const catalogPath = "/explore/services"

function catalogHref(query: string, page = 1, category = "") {
  const params = new URLSearchParams()
  if (query) params.set("q", query)
  if (page > 1) params.set("page", String(page))
  if (category) params.set("category", category)
  return params.size ? `${catalogPath}?${params}` : catalogPath
}

export function PublicServicesPage() {
  const router = useRouter()
  const params = useSearchParams()
  const query = (params.get("q") ?? "").trim().slice(0, 120)
  const category = serviceIconOptions.some(
    (option) => option.value === params.get("category"),
  )
    ? (params.get("category") ?? "")
    : ""
  const [search, setSearch] = useState(query)
  const [previousQuery, setPreviousQuery] = useState(query)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [typedQueries, setTypedQueries] = useState<string[]>([])
  if (previousQuery !== query) {
    const { fromTyping, pending } = settleSearch(typedQueries, query)
    setPreviousQuery(query)
    setTypedQueries(pending)
    if (!fromTyping) setSearch(query)
  }
  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
    },
    [],
  )
  const requestedPage = params.get("page") ?? ""
  const page = /^[1-9][0-9]{0,4}$/.test(requestedPage)
    ? Number(requestedPage)
    : 1
  const resource = useAsyncResource(
    (signal) => listPublicServices(query, page, signal, category),
    [query, page, category],
    {
      fallbackError: "We couldn't load services. Please try again.",
    },
  )
  const pageCount = resource.data
    ? lastPage(resource.data.total, resource.data.pageSize)
    : 1
  // An old link can name a page that no longer exists.
  const pastEnd =
    !resource.loading &&
    !resource.error &&
    !!resource.data?.total &&
    page > pageCount
  useEffect(() => {
    if (pastEnd)
      router.replace(catalogHref(query, pageCount, category), { scroll: false })
  }, [pastEnd, router, query, pageCount, category])

  function showSearch(text: string, nextCategory: string) {
    const unchanged = text === (typedQueries.at(-1) ?? query)
    if (unchanged && nextCategory === category) return
    if (!unchanged) setTypedQueries((current) => [...current, text])
    router.push(catalogHref(text, 1, nextCategory), { scroll: false })
  }

  return (
    <>
      <PinnedHero>
        <section
          data-services-hero-destination
          aria-labelledby="services-hero-heading"
          className="public-services-services-hero"
        >
          <div
            data-services-hero-surface
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-white"
          />
          <div className="public-services-services-hero-copy">
            <div
              data-services-hero-card
              aria-hidden="true"
              className="public-services-services-hero-card"
            >
              <span data-services-hero-line="top" />
              <span data-services-hero-line="bottom" />
              <span data-services-hero-line="left" />
              <span data-services-hero-line="right" />
            </div>
            <ServicesHeroBackLink />
            <ServicesHeroCopy
              headingId="services-hero-heading"
              description="Explore our services, discover what fits, and share what you have in mind. A conversation comes before any commitment."
            />
            <a
              href="#services-catalog"
              aria-label="Browse services"
              data-services-hero-scroll
              className="mt-8 inline-flex size-10 items-center justify-center rounded text-[#203f8c]"
            >
              <ChevronDown size={20} aria-hidden="true" />
            </a>
          </div>
        </section>
      </PinnedHero>
      <div className="relative z-10 mx-auto max-w-[1264px] bg-white pt-12 before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-[100cqw] before:-translate-x-1/2 before:border-t before:border-[#121214]/10 before:bg-white before:content-['']">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 -bottom-[120px] left-1/2 w-[100cqw] -translate-x-1/2 max-[761px]:-bottom-[96px]"
        >
          <span
            data-catalog-frame="left"
            className="absolute inset-y-0 left-[max(24px,calc((100cqw-1264px)/2))] w-px bg-(--catalog-line)"
          />
          <span
            data-catalog-frame="right"
            className="absolute inset-y-0 right-[max(24px,calc((100cqw-1264px)/2))] w-px bg-(--catalog-line)"
          />
        </div>
        <div className="px-8 max-[761px]:px-4">
          <h2
            data-reveal
            className="mb-5! text-[clamp(24px,2.5vw,34px)]! leading-tight! tracking-[-0.04em]! text-[#121214]"
          >
            Explore our services
          </h2>
          <div
            id="services-catalog"
            role="search"
            className="grid grid-cols-[minmax(0,1fr)_224px] gap-3 max-[700px]:grid-cols-1"
          >
            <SearchField
              size="large"
              id="service-search"
              name="q"
              label="Search services"
              containerClassName="bg-transparent !shadow-none focus-within:bg-transparent"
              className="focus-visible:!outline-none"
              maxLength={120}
              placeholder="Search services..."
              value={search}
              onChange={(event) => {
                const value = event.target.value
                setSearch(value)
                if (searchTimer.current) clearTimeout(searchTimer.current)
                searchTimer.current = setTimeout(() => {
                  showSearch(value.trim(), category)
                  searchTimer.current = null
                }, 300)
              }}
            />
            <Select
              value={category || "all"}
              onValueChange={(value) => {
                if (searchTimer.current) clearTimeout(searchTimer.current)
                searchTimer.current = null
                showSearch(search.trim(), value === "all" ? "" : value)
              }}
            >
              <SelectTrigger
                className={cn(
                  "h-12 rounded-xl border-[#dce3ee] bg-transparent px-4 text-sm font-semibold text-[#17233a] shadow-[0_1px_2px_rgb(31_55_94_/_4%)]",
                  focusRing,
                )}
                aria-label="Filter services by category"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {serviceIconOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div
            aria-hidden="true"
            data-catalog-divider
            className="relative left-1/2 mt-3 w-[100cqw] -translate-x-1/2 border-t border-[#121214]/15"
          />
          {resource.loading || pastEnd ? (
            <PublicState loading message="Finding services for you…" />
          ) : resource.error ? (
            <PublicState message={resource.error} onRetry={resource.retry} />
          ) : !resource.data?.services.length ? (
            <PublicState
              message={
                query || category
                  ? "No services match your search or category. Try another filter."
                  : "New services are on their way. Please check back soon."
              }
            />
          ) : (
            <>
              <div className="mt-3 grid grid-cols-4 gap-3 max-[1200px]:grid-cols-3 max-[960px]:grid-cols-2 max-[560px]:grid-cols-1">
                {resource.data.services.map((service) => (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    href={publicServicePath(service)}
                  />
                ))}
              </div>
              <ServicePagination
                from={(resource.data.page - 1) * resource.data.pageSize + 1}
                to={Math.min(
                  resource.data.page * resource.data.pageSize,
                  resource.data.total,
                )}
                total={resource.data.total}
                page={resource.data.page}
                pageCount={pageCount}
                onPageChange={(nextPage) =>
                  router.push(catalogHref(query, nextPage, category), {
                    scroll: false,
                  })
                }
              />
            </>
          )}
        </div>
      </div>
    </>
  )
}

export function PublicServiceDetails({
  service,
}: {
  service: PublicService | null
}) {
  const router = useRouter()
  return (
    <>
      <HistoryBackLink href={catalogPath} className="public-services-back" />
      {!service ? (
        <div className="public-services-state" role="alert">
          <p>Service details are temporarily unavailable.</p>
          <button
            type="button"
            className="public-services-secondary"
            onClick={() => router.refresh()}
          >
            Try again
          </button>
        </div>
      ) : (
        <ServiceDetailContent service={service} />
      )}
    </>
  )
}

function ServiceDetailContent({ service }: { service: PublicService }) {
  const inquiryHref = publicServicePath(service) + "/inquire"
  return (
    <>
      <div className="public-services-detail-hero">
        <div className="public-services-detail-copy">
          <h1>{service.name}</h1>
          <p className="public-services-description">{service.description}</p>
          {service.keyBenefits.length > 0 && (
            <SimpleAccordion
              items={service.keyBenefits}
              className="mt-7"
              titleClassName="public-services-benefit-title"
            />
          )}
          {service.pricing?.amount !== null &&
            service.pricing?.amount !== undefined &&
            service.pricing.pricingModel !== "CUSTOM_QUOTE" && (
              <span className="public-services-price">
                {priceLabel(service.pricing)}
              </span>
            )}
          <Link
            href={inquiryHref}
            data-service-inquiry-link
            className={`${buttonPrimaryClass} mt-6`}
          >
            Start your Inquiry
            <ArrowUpRight size={18} />
          </Link>
          <p className="public-services-small">
            An inquiry starts a conversation. It does not confirm a booking.
          </p>
        </div>
        <ServiceVisual
          key={`${service.id}:${service.imageUrl ?? ""}`}
          service={service}
          large
        />
      </div>
      {!!service.packages.length && (
        <section
          className="public-services-detail-section"
          aria-labelledby="plans-heading"
        >
          <h2 id="plans-heading">Find a plan that fits.</h2>
          <div className="public-services-benefits">
            {service.packages.map((plan) => (
              <article className="public-services-plan" key={plan.id}>
                {plan.isRecommended && (
                  <span className="public-services-recommended">
                    Recommended
                  </span>
                )}
                <h3>{plan.name}</h3>
                <p>{plan.description}</p>
                <strong className="public-services-price">
                  {priceLabel(plan.pricing)}
                </strong>
                <ul>
                  {plan.includedFeatures.map((feature, index) => (
                    <li key={index}>
                      <Check size={15} />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  href={inquiryHref}
                  data-service-inquiry-link
                  className="public-services-secondary"
                >
                  Discuss this service
                  <ArrowUpRight size={16} />
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}
      {!!service.clientRequirements.length && (
        <section
          className="public-services-detail-section"
          aria-labelledby="requirements-heading"
        >
          <h2 id="requirements-heading">Helpful to have in mind.</h2>
          <ul className="public-services-requirements">
            {service.clientRequirements.map((item, index) => (
              <li key={index}>
                <Check size={17} />
                {item}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
