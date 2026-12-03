"use client"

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
import { publicServicePath } from "../model/public-service-link"
import { withInquiryService } from "../model/service-inquiry-link"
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
  if (previousQuery !== query) {
    setPreviousQuery(query)
    setSearch(query)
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

  return (
    <>
      <style>{servicePageStyles}</style>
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
      <div className="relative z-10 bg-white pt-12 before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-[100cqw] before:-translate-x-1/2 before:border-t before:border-[#121214]/10 before:bg-white before:shadow-[0_-4px_16px_rgb(7_15_31_/_6%)] before:content-['']">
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
                router.push(catalogHref(value.trim(), 1, category), {
                  scroll: false,
                })
                searchTimer.current = null
              }, 300)
            }}
          />
          <Select
            value={category || "all"}
            onValueChange={(value) => {
              if (searchTimer.current) clearTimeout(searchTimer.current)
              searchTimer.current = null
              router.push(
                catalogHref(search.trim(), 1, value === "all" ? "" : value),
                { scroll: false },
              )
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
        {resource.loading ? (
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
            <div className="mt-6 grid grid-cols-4 gap-3 max-[1200px]:grid-cols-3 max-[960px]:grid-cols-2 max-[560px]:grid-cols-1">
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
              pageCount={Math.max(
                1,
                Math.ceil(resource.data.total / resource.data.pageSize),
              )}
              onPageChange={(nextPage) =>
                router.push(catalogHref(query, nextPage, category), {
                  scroll: false,
                })
              }
            />
          </>
        )}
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
      <style>{servicePageStyles}</style>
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
  const inquiryHref = withInquiryService("/register", service.id)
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

const servicePageStyles = `
.public-services-main:has(> [data-pinned-hero] > div > .public-services-services-hero) {
  max-width: none;
  padding-top: 0;
}
.public-services-services-hero {
  position: relative;
  z-index: 51;
  isolation: isolate;
  display: grid;
  align-items: center;
  width: 100cqw;
  min-height: 100vh;
  margin-inline: calc((100% - 100cqw) / 2);
  padding: 3rem max(24px, calc((100cqw - 1264px) / 2));
  padding-bottom: calc(3rem + var(--landing-header-height));
}
.public-services-services-hero-copy {
  position: relative;
  z-index: 1;
  display: flex;
  min-height: min(60vh, 600px);
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: clamp(24px, 4vw, 56px);
  text-align: center;
}
.public-services-services-hero-card {
  position: absolute;
  z-index: 0;
  inset: 0;
  pointer-events: none;
}
.public-services-services-hero-card span {
  position: absolute;
  background: var(--catalog-line);
}
.public-services-services-hero-card span[data-services-hero-line="top"],
.public-services-services-hero-card span[data-services-hero-line="bottom"] {
  left: 50%;
  width: 100cqw;
  height: 1px;
  transform: translateX(-50%);
}
.public-services-services-hero-card span[data-services-hero-line="top"] {
  top: 0;
}
.public-services-services-hero-card span[data-services-hero-line="bottom"] {
  bottom: 0;
}
.public-services-services-hero-card span[data-services-hero-line="left"],
.public-services-services-hero-card span[data-services-hero-line="right"] {
  top: 50%;
  width: 1px;
  height: 100vh;
  transform: translateY(-50%);
}
.public-services-services-hero-card span[data-services-hero-line="left"] {
  left: 0;
}
.public-services-services-hero-card span[data-services-hero-line="right"] {
  right: 0;
}
.public-services-services-hero-copy h1 {
  align-items: center;
  margin-top: 0;
  font-size: clamp(30px, 5.7vw, 88px);
  letter-spacing: -0.055em;
}
.public-services-main .public-services-services-hero-copy h1 > span:first-child {
  color: var(--catalog-ink);
}
.public-services-services-hero-copy p {
  max-width: 590px;
  margin-inline: auto;
  font-size: clamp(14px, 1.2vw, 17px);
  line-height: 1.65;
  color: var(--catalog-muted);
}
.public-services-service-visual,
.public-services-detail-visual {
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: linear-gradient(135deg, #dedfe9, #e5e8fb);
  color: var(--catalog-blue);
  aspect-ratio: 1.65;
}
.public-services-detail-visual {
  aspect-ratio: 1.12;
  border-radius: 6px;
}
.public-services-cover-image {
  object-fit: cover;
}
.public-services-price {
  display: block;
  margin-block: 20px;
  font-size: 14px;
  font-weight: 500;
  color: var(--catalog-ink);
}
.public-services-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 22px;
  padding: 65px 25px;
  min-height: 230px;
  border: 1px solid var(--catalog-line);
  border-radius: 6px;
  color: var(--catalog-muted);
  font-size: 14px;
  text-align: center;
  margin-top: 30px;
  line-height: 1.8;
}
.public-services-loading-mark {
  display: block;
  width: 26px;
  height: 26px;
  border: 2px solid #d7d6d2;
  border-top-color: #2f5bff;
  border-radius: 50%;
  animation: public-services-publicLoading 900ms linear infinite;
}
@keyframes public-services-publicLoading {
  to {
    transform: rotate(360deg);
  }
}
.public-services-detail-hero {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 70px;
  align-items: start;
  margin-top: 30px;
}
.public-services-detail-copy h1 {
  margin-top: 0;
  font-size: clamp(34px, 4vw, 52px);
  letter-spacing: -1.8px;
}
.public-services-description {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 15px;
  line-height: 1.95;
  color: var(--catalog-muted);
}
@keyframes public-services-serviceTextFadeUp {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .public-services-detail-copy > h1,
  .public-services-detail-copy > .public-services-description,
  .public-services-benefit-title {
    animation: public-services-serviceTextFadeUp 600ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
  }
  .public-services-detail-copy > .public-services-description {
    animation-delay: 90ms;
  }
  .public-services-benefit-title {
    animation-delay: 180ms;
  }
}
.public-services-detail-copy > .public-services-small {
  margin-top: 18px;
}
.public-services-detail-section {
  padding-top: 75px;
}
.public-services-main .public-services-detail-section h2 {
  margin-bottom: 30px;
  font-size: 32px;
  line-height: 1.3;
  letter-spacing: -1px;
  font-weight: 500;
}
.public-services-benefits {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 22px;
}
.public-services-benefits > article {
  position: relative;
  padding: 28px;
  border: 1px solid var(--catalog-line);
  border-radius: 6px;
  overflow-wrap: anywhere;
}
.public-services-benefits > article > svg {
  color: var(--catalog-blue);
  margin-bottom: 16px;
}
.public-services-benefits h3 {
  font-size: 19px;
  line-height: 1.5;
  font-weight: 500;
  letter-spacing: -0.4px;
}
.public-services-benefits p {
  margin-top: 15px;
  font-size: 13px;
  line-height: 1.9;
  color: var(--catalog-muted);
  white-space: pre-wrap;
}
.public-services-plan ul,
.public-services-requirements {
  display: grid;
  gap: 14px;
  padding: 0;
  list-style: none;
  margin: 25px 0;
  font-size: 13px;
  line-height: 1.8;
}
.public-services-plan li,
.public-services-requirements li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.public-services-plan li > svg,
.public-services-requirements li > svg {
  flex-shrink: 0;
  margin-top: 4px;
  color: var(--catalog-blue);
}
.public-services-recommended {
  display: inline-block;
  padding: 5px 8px;
  background: #e0e6ff;
  color: #2345c8;
  font-size: 10px;
  border-radius: 4px;
  margin-bottom: 18px;
}

@media (max-width: 1000px) {
  .public-services-benefits {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .public-services-detail-hero {
    gap: 35px;
  }
}
@media (max-width: 760px) {
  .public-services-detail-hero {
    grid-template-columns: 1fr;
    gap: 35px;
  }
  .public-services-detail-visual {
    grid-row: 1;
    aspect-ratio: 1.5;
  }
  .public-services-detail-copy h1 {
    font-size: 38px;
  }
  .public-services-detail-section {
    padding-top: 50px;
  }
}
@media (max-width: 540px) {
  .public-services-benefits {
    grid-template-columns: 1fr;
  }
  .public-services-main .public-services-detail-section h2 {
    font-size: 28px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .public-services-loading-mark {
    animation: none;
  }
}

/* Match the client service cards with a cobalt base and circular hover reveal. */
@media (max-width: 760px) {
  .public-services-services-hero-copy h1 {
    font-size: 43px;
    letter-spacing: -1.8px;
  }
}
@media (max-width: 540px) {
  .public-services-services-hero-copy h1 {
    font-size: 38px;
  }
}
`
