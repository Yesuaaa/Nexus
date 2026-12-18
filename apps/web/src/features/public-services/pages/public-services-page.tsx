"use client"

import "./public-services-page.css"
import Image from "next/image"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { LandingAccordionSection } from "@/features/landing/components/landing-accordion-section"
import { Skeleton } from "@/components/ui/skeleton"
import { HistoryBackLink } from "@/components/ui/history-back-link"
import { PublicPagination } from "@/components/ui/public-pagination"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { ViewCrossfadePanel } from "@/components/ui/view-crossfade"
import type { ServiceIconKey } from "@/features/services/api/services-api"
import { ServiceIcon } from "@/features/services/components/service-icon"
import { ServiceThumbnail } from "@/features/services/components/service-thumbnail"
import {
  PublicCatalogHero,
  PublicCatalogToolbar,
  type CatalogView,
} from "@/features/landing/components/public-catalog"
import { LandingHeroRings } from "@/features/landing/components/landing-hero-rings"
import { LandingRevealLine } from "@/features/landing/components/landing-reveal"
import {
  publicContentWidth,
  publicPaletteClass,
} from "@/features/landing/components/landing-layout"
import {
  publicActionClass,
  publicArrowMotionClass,
} from "@/features/landing/components/public-button-styles"
import { ArrowUpRight, Check, LayoutGrid } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useAsyncResource } from "@/lib/use-async-resource"
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion"
import { cn } from "@/lib/utils"
import { listPublicServices } from "../api/public-services-api"
import { publicServiceSecondaryClass } from "../components/public-service-styles"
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
          : "public-catalog-visual"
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
            sizes={
              large
                ? "(max-width: 760px) 100vw, (max-width: 1360px) 50vw, 600px"
                : sizes
            }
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
          className={publicServiceSecondaryClass}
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
  ["all", "All services"] as const,
  ...Object.entries(catalogCategoryLabels),
]

function CatalogSkeleton({ view }: { view: CatalogView }) {
  return (
    <>
      <p className="sr-only" role="status">
        Finding services for you…
      </p>
      <ul
        className="public-catalog-results"
        data-view={view}
        aria-hidden="true"
      >
        {Array.from({ length: catalogPageSize }, (_, index) => (
          <li key={index}>
            <div className="public-catalog-entry">
              <Skeleton className="public-catalog-visual w-full" />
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
        className={`public-catalog-entry group/service-card ${publicArrowMotionClass}`}
      >
        <ServiceVisual
          key={service.imageUrl}
          service={service}
          sizes={view === "list" ? "156px" : undefined}
        />
        <h2>{service.name}</h2>
        <p>{service.description}</p>
        <ArrowUpRight
          className="public-catalog-action"
          size={16}
          aria-hidden="true"
        />
      </Link>
    </li>
  ))

  return reducedMotion ? (
    <ul className="public-catalog-results" data-view={view}>
      {entries}
    </ul>
  ) : (
    <ViewCrossfadePanel as="ul" view={view} className="public-catalog-results">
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
      className={`public-catalog ${publicContentWidth} ${publicPaletteClass}`}
    >
      <PublicCatalogHero
        headingId="services-hero-heading"
        subject="services"
        description="Launch a brand, build a website, or reach new customers. Choose a service to see what’s included."
      />
      <Tabs
        value={activeTab}
        activationMode="manual"
        onValueChange={(value) =>
          navigate(search.trim(), value === "all" ? "" : value, view)
        }
      >
        <PublicCatalogToolbar
          id="services-catalog"
          searchId="service-search"
          toolbarRef={catalogControls}
          labels={{
            categories: "Service categories",
            search: "Search services",
            view: "Service view",
          }}
          activeTab={activeTab}
          tabs={catalogTabs}
          total={unfiltered.data?.total}
          search={search}
          view={view}
          onSearchChange={(event) => {
            const value = event.target.value
            setSearch(value)
            if (searchTimer.current) clearTimeout(searchTimer.current)
            searchTimer.current = setTimeout(() => {
              searchTimer.current = null
              if (value.trim() !== (typedQueries.at(-1) ?? query))
                navigate(value.trim(), category, view)
            }, 300)
          }}
          onViewChange={(nextView) => {
            if (nextView === view) return
            const text = search.trim()
            navigate(text, category, nextView, text === query ? page : 1)
          }}
        />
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
    <div className={`public-service-detail ${publicPaletteClass}`}>
      {service ? (
        <ServiceDetailContent service={service} />
      ) : (
        <>
          <ServiceBreadcrumb />
          <PublicState
            message="Service details are temporarily unavailable."
            onRetry={() => router.refresh()}
          />
        </>
      )}
    </div>
  )
}

function ServiceBreadcrumb({ category }: { category?: string }) {
  return (
    <nav aria-label="Service breadcrumb">
      <ol className="flex flex-wrap items-center gap-3 text-sm text-(color:--catalog-muted)">
        <li>
          <HistoryBackLink
            href={catalogPath}
            historyPath={catalogPath}
            className="inline-flex items-center gap-2 font-semibold text-(color:--landing-action) hover:text-(color:--landing-action-hover)"
          >
            <LayoutGrid size={14} aria-hidden="true" />
            All services
          </HistoryBackLink>
        </li>
        {category && (
          <li className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="text-(color:--catalog-muted)/65"
            >
              /
            </span>
            <span>{category}</span>
          </li>
        )}
      </ol>
    </nav>
  )
}

function ServiceDetailContent({ service }: { service: PublicService }) {
  const inquiryHref = publicServicePath(service) + "/inquire"
  const category = Object.hasOwn(catalogCategoryLabels, service.iconKey)
    ? catalogCategoryLabels[service.iconKey as ServiceIconKey]
    : undefined
  const title = service.name.trim().split(/\s+/)
  const lastWord = title.pop() ?? ""
  const accent = /[.!?…]$/.test(lastWord) ? lastWord : lastWord + "."
  const showPrice =
    service.pricing?.amount != null &&
    service.pricing.pricingModel !== "CUSTOM_QUOTE"

  return (
    <>
      <section
        aria-labelledby="service-detail-heading"
        className="public-services-detail-hero"
      >
        <div className="public-services-detail-copy">
          <ServiceBreadcrumb category={category} />
          <h1
            id="service-detail-heading"
            aria-label={service.name}
            data-hero-reveal
          >
            {title.length > 0 && (
              <>
                <LandingRevealLine>{title.join(" ")}</LandingRevealLine>{" "}
              </>
            )}
            <span className="public-services-detail-accent">
              <LandingRevealLine delay={80}>{accent}</LandingRevealLine>
              <LandingHeroRings className="public-services-detail-rings" />
            </span>
          </h1>
          <p data-hero-fade className="public-services-description">
            {service.description}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              asChild
              className={`${publicActionClass} min-h-11 px-5 font-semibold`}
            >
              <Link href={inquiryHref} data-service-inquiry-link>
                Start an inquiry
              </Link>
            </Button>
            {showPrice && (
              <span className="text-sm font-medium">
                {priceLabel(service.pricing)}
              </span>
            )}
          </div>
          <p className="mt-2.5 text-[13px] leading-[1.85] text-(color:--catalog-muted)">
            An inquiry starts a conversation. It does not confirm a booking.
          </p>
        </div>
        <ServiceVisual
          key={`${service.id}:${service.imageUrl ?? ""}`}
          service={service}
          large
        />
      </section>
      {!!service.keyBenefits.length && (
        <LandingAccordionSection
          id="benefits"
          title="Key benefits"
          items={service.keyBenefits}
        />
      )}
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
                  className={publicServiceSecondaryClass}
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
