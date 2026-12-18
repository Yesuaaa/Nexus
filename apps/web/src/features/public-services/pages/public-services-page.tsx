"use client"

import "./public-services-page.css"
import Image from "next/image"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { ManagementViewToggle } from "@/components/layout/management-view-toggle"
import { SimpleAccordion } from "@/components/ui/simple-accordion"
import { SearchField } from "@/components/ui/search-field"
import { Skeleton } from "@/components/ui/skeleton"
import { HistoryBackLink } from "@/components/ui/history-back-link"
import { PublicPagination } from "@/components/ui/public-pagination"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { GridViewIcon, ListViewIcon } from "@/components/ui/view-icons"
import { ViewCrossfadePanel } from "@/components/ui/view-crossfade"
import type { ServiceIconKey } from "@/features/services/api/services-api"
import { ServiceIcon } from "@/features/services/components/service-icon"
import { ServiceThumbnail } from "@/features/services/components/service-thumbnail"
import { LandingHeroRings } from "@/features/landing/components/landing-hero-rings"
import { LandingRevealLine } from "@/features/landing/components/landing-reveal"
import {
  publicContentWidth,
  publicPaletteClass,
} from "@/features/landing/components/landing-layout"
import {
  buttonPrimaryClass,
  publicArrowMotionClass,
} from "@/features/landing/components/public-button-styles"
import { ArrowUpRight, Check } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useAsyncResource } from "@/lib/use-async-resource"
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion"
import { cn } from "@/lib/utils"
import { listPublicServices } from "../api/public-services-api"
import { lastPage, settleSearch } from "../model/catalog-search"
import { publicServicePath } from "../model/public-service-link"
import { priceLabel, type PublicService } from "../model/types"

function ServiceVisual({
  service,
  large = false,
  sizes = "(max-width: 600px) 100vw, (max-width: 900px) 50vw, 33vw",
}: {
  service: PublicService
  large?: boolean
  sizes?: string
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">(
    "loading",
  )

  return (
    <div
      className={
        large
          ? "public-services-detail-visual group/service-card"
          : "public-services-service-visual"
      }
    >
      {service.imageUrl && status !== "failed" ? (
        <div className="absolute inset-0 transition-transform duration-500 ease-out motion-safe:group-hover/service-card:scale-105 motion-safe:group-focus-visible/service-card:scale-105 motion-reduce:transition-none">
          {!large && <ServiceThumbnail src={service.imageUrl} />}
          <Image
            src={service.imageUrl}
            alt={large ? service.imageAltText || service.name : ""}
            fill
            loading={large ? "eager" : undefined}
            sizes={large ? "(max-width: 760px) 100vw, 50vw" : sizes}
            unoptimized
            onLoad={() => setStatus("loaded")}
            onError={() => setStatus("failed")}
            className={cn(
              "public-services-cover-image object-cover",
              !large &&
                "bg-(--portal-selected) transition-opacity duration-200 motion-reduce:transition-none",
              !large && status === "loading" && "opacity-0",
            )}
          />
        </div>
      ) : (
        <ServiceIcon iconKey={service.iconKey} size={large ? 110 : 44} />
      )}
    </div>
  )
}

function PublicState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="public-services-state" role={onRetry ? "alert" : "status"}>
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
const catalogPageSize = 6

const catalogCategoryLabels = {
  design: "Design",
  code: "Development",
  advertising: "Marketing",
  video: "Production",
  business: "Support",
  social: "Social",
  search: "SEO",
  email: "Email",
  sparkles: "General",
} satisfies Record<ServiceIconKey, string>

const catalogTabs = [
  ["all", "All services"],
  ...Object.entries(catalogCategoryLabels),
]

const catalogViews = [
  { value: "grid", label: "Grid view", icon: GridViewIcon },
  { value: "list", label: "List view", icon: ListViewIcon },
] as const

type CatalogView = (typeof catalogViews)[number]["value"]

function CatalogSkeleton({ view }: { view: CatalogView }) {
  return (
    <>
      <p className="sr-only" role="status">
        Finding services for you…
      </p>
      <ul
        className="public-services-catalog-results"
        data-view={view}
        aria-hidden="true"
      >
        {Array.from({ length: catalogPageSize }, (_, index) => (
          <li key={index}>
            <div className="public-services-catalog-entry">
              <Skeleton className="public-services-service-visual w-full" />
              <Skeleton className="h-5 w-3/4 [grid-area:title]" />
              <div className="grid gap-2 py-1 [grid-area:description]">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-3/5" />
              </div>
              <Skeleton className="size-4 justify-self-end [grid-area:action]" />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function CatalogResults({
  services,
  view,
  reducedMotion = false,
}: {
  services: PublicService[]
  view: CatalogView
  reducedMotion?: boolean
}) {
  const entries = services.map((service) => (
    <li key={service.id}>
      <Link
        href={publicServicePath(service)}
        aria-label={`View details for ${service.name}`}
        className={`public-services-catalog-entry group/service-card ${publicArrowMotionClass}`}
      >
        <ServiceVisual
          key={service.imageUrl}
          service={service}
          sizes={view === "list" ? "156px" : undefined}
        />
        <h2>{service.name}</h2>
        <p>{service.description}</p>
        <ArrowUpRight
          className="public-services-catalog-arrow"
          size={16}
          aria-hidden="true"
        />
      </Link>
    </li>
  ))

  return reducedMotion ? (
    <ul className="public-services-catalog-results" data-view={view}>
      {entries}
    </ul>
  ) : (
    <ViewCrossfadePanel
      as="ul"
      view={view}
      className="public-services-catalog-results"
    >
      {entries}
    </ViewCrossfadePanel>
  )
}

function catalogHref(
  query: string,
  page: number,
  category: string,
  view: CatalogView,
) {
  const params = new URLSearchParams()
  if (query) params.set("q", query)
  if (page > 1) params.set("page", String(page))
  if (category) params.set("category", category)
  if (view === "list") params.set("view", view)
  return params.size ? `${catalogPath}?${params}` : catalogPath
}

function CatalogHero() {
  return (
    <section
      aria-labelledby="services-hero-heading"
      className="public-services-catalog-hero"
    >
      <h1 id="services-hero-heading" data-hero-reveal>
        <LandingRevealLine>Our</LandingRevealLine>{" "}
        <LandingRevealLine delay={80} className="text-(color:--catalog-blue)">
          services.
        </LandingRevealLine>
      </h1>
      <LandingHeroRings className="public-services-catalog-rings" />
      <p data-hero-fade>
        Launch a brand, build a website, or reach new customers. Choose a
        service to see what’s included.
      </p>
    </section>
  )
}

export function PublicServicesPage() {
  const params = useSearchParams()
  const reducedMotion = usePrefersReducedMotion()
  const query = (params.get("q") ?? "").trim().slice(0, 120)
  const requestedCategory = params.get("category") ?? ""
  const category = Object.hasOwn(catalogCategoryLabels, requestedCategory)
    ? requestedCategory
    : ""
  const view: CatalogView = params.get("view") === "list" ? "list" : "grid"
  const requestedPage = params.get("page") ?? ""
  const page = /^[1-9][0-9]{0,4}$/.test(requestedPage)
    ? Number(requestedPage)
    : 1
  const [selection, setSelection] = useState({
    query,
    category,
    page,
    categoryChanged: false,
  })
  if (
    selection.query !== query ||
    selection.category !== category ||
    selection.page !== page
  ) {
    setSelection({
      query,
      category,
      page,
      categoryChanged: selection.category !== category,
    })
  }

  const [search, setSearch] = useState(query)
  const [previousQuery, setPreviousQuery] = useState(query)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const catalogControls = useRef<HTMLDivElement>(null)
  const resultsPanel = useRef<HTMLDivElement>(null)
  const [typedQueries, setTypedQueries] = useState<string[]>([])
  if (previousQuery !== query) {
    const { fromTyping, pending } = settleSearch(typedQueries, query)
    setPreviousQuery(query)
    setTypedQueries(pending)
    if (!fromTyping) setSearch(query)
  }

  useEffect(() => {
    function cancelSearch() {
      if (searchTimer.current) clearTimeout(searchTimer.current)
      searchTimer.current = null
    }

    window.addEventListener("popstate", cancelSearch)
    return () => {
      window.removeEventListener("popstate", cancelSearch)
      cancelSearch()
    }
  }, [])

  const isFirstUnfilteredPage = page === 1 && !query && !category
  const fallbackError = "We couldn't load services. Please try again."
  const unfiltered = useAsyncResource(
    (signal) =>
      listPublicServices("", 1, signal, { pageSize: catalogPageSize }),
    [],
    { fallbackError },
  )
  const filtered = useAsyncResource(
    (signal) =>
      listPublicServices(query, page, signal, {
        category,
        pageSize: catalogPageSize,
      }),
    [query, page, category],
    { enabled: !isFirstUnfilteredPage, fallbackError },
  )
  const resource = isFirstUnfilteredPage ? unfiltered : filtered
  const { data } = resource
  const pageCount = data ? lastPage(data.total, data.pageSize) : 1
  // An old link can name a page that no longer exists.
  const pastEnd =
    !resource.loading && !resource.error && !!data?.total && page > pageCount
  useEffect(() => {
    if (pastEnd)
      window.history.replaceState(
        null,
        "",
        catalogHref(query, pageCount, category, view),
      )
  }, [pastEnd, query, pageCount, category, view])

  function navigate(
    text: string,
    nextCategory: string,
    nextView: CatalogView,
    nextPage = 1,
  ) {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = null
    const href = catalogHref(text, nextPage, nextCategory, nextView)
    if (href === window.location.pathname + window.location.search) return
    if (text !== (typedQueries.at(-1) ?? query)) {
      setTypedQueries((current) => [...current, text])
    }
    window.history.pushState(null, "", href)
  }

  const activeTab = category || "all"

  return (
    <div
      className={`public-services-catalog ${publicContentWidth} ${publicPaletteClass}`}
    >
      <CatalogHero />
      <Tabs
        value={activeTab}
        activationMode="manual"
        onValueChange={(value) =>
          navigate(search.trim(), value === "all" ? "" : value, view)
        }
      >
        <div
          id="services-catalog"
          ref={catalogControls}
          className="public-services-catalog-toolbar"
        >
          <TabsList
            aria-label="Service categories"
            variant="underline"
            indicatorValue={activeTab}
            className="public-services-catalog-tabs w-auto gap-x-5 gap-y-0 border-b-0 px-0 max-[560px]:px-0"
          >
            {catalogTabs.map(([value, label]) => (
              <TabsTrigger
                key={value}
                value={value}
                variant="underline"
                className="public-services-catalog-tab"
              >
                {label}
                {value === "all" && unfiltered.data && (
                  <sup className="ml-0.5 text-[0.7em]" aria-hidden="true">
                    {unfiltered.data.total}
                  </sup>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="public-services-catalog-controls">
            <div role="search" className="min-w-0 flex-1">
              <SearchField
                id="service-search"
                name="q"
                label="Search services"
                fullWidth
                containerClassName="public-services-catalog-search h-9 bg-(--catalog-control)"
                maxLength={120}
                placeholder="Search services"
                value={search}
                onChange={(event) => {
                  const value = event.target.value
                  setSearch(value)
                  if (searchTimer.current) clearTimeout(searchTimer.current)
                  searchTimer.current = setTimeout(() => {
                    searchTimer.current = null
                    if (value.trim() !== (typedQueries.at(-1) ?? query))
                      navigate(value.trim(), category, view)
                  }, 300)
                }}
              />
            </div>
            <ManagementViewToggle
              active={view}
              views={catalogViews}
              ariaLabel="Service view"
              iconOnly
              className="gap-0.5 border-0 bg-transparent p-0"
              onChange={(nextView) => {
                if (nextView === view) return
                const text = search.trim()
                navigate(text, category, nextView, text === query ? page : 1)
              }}
            />
          </div>
        </div>
        {catalogTabs.map(([value]) =>
          value === activeTab ? null : (
            <TabsContent key={value} value={value} />
          ),
        )}
        <TabsContent
          key={activeTab}
          value={activeTab}
          ref={resultsPanel}
          className="mt-0"
          aria-busy={resource.loading || pastEnd}
        >
          {resource.loading || pastEnd ? (
            <CatalogSkeleton view={view} />
          ) : resource.error ? (
            <PublicState message={resource.error} onRetry={resource.retry} />
          ) : !data?.services.length ? (
            <PublicState
              message={
                query || category
                  ? "No services match your search or category. Try another filter."
                  : "New services are on their way. Please check back soon."
              }
            />
          ) : (
            <>
              {reducedMotion ? (
                <CatalogResults
                  services={data.services}
                  view={view}
                  reducedMotion
                />
              ) : (
                <motion.div
                  data-catalog-results
                  className="grid"
                  initial={
                    selection.categoryChanged ? { y: 3, opacity: 0.94 } : false
                  }
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                >
                  <AnimatePresence initial={false}>
                    <CatalogResults
                      key={view}
                      services={data.services}
                      view={view}
                    />
                  </AnimatePresence>
                </motion.div>
              )}
              <PublicPagination
                label="Service pages"
                status={`Page ${data.page} of ${pageCount}, ${data.total} services`}
                page={data.page}
                pageCount={pageCount}
                onPageChange={(nextPage) => {
                  const text = search.trim()
                  navigate(text, category, view, text === query ? nextPage : 1)
                  resultsPanel.current?.focus({ preventScroll: true })
                  catalogControls.current?.scrollIntoView({ block: "start" })
                }}
              />
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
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
          <h1 data-hero-reveal>
            <LandingRevealLine>{service.name}</LandingRevealLine>
          </h1>
          <p data-hero-fade className="public-services-description">
            {service.description}
          </p>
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
          <h2 id="plans-heading" data-scroll-reveal="heading">
            <LandingRevealLine>Find a plan</LandingRevealLine>{" "}
            <LandingRevealLine delay={80}>that fits.</LandingRevealLine>
          </h2>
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
          <h2 id="requirements-heading" data-scroll-reveal="heading">
            <LandingRevealLine>Helpful to have</LandingRevealLine>{" "}
            <LandingRevealLine delay={80}>in mind.</LandingRevealLine>
          </h2>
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
