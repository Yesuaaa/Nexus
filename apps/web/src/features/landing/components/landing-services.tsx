"use client"

import { useRef, useState, type PointerEvent } from "react"
import Image from "next/image"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"
import { ArrowUpRight, Sparkles } from "lucide-react"
import { useAsyncResource } from "@/lib/use-async-resource"
import { listPublicServices } from "@/features/public-services/api/public-services-api"
import { publicServicePath } from "@/features/public-services/model/public-service-link"
import type { PublicService } from "@/features/public-services/model/types"
import { ServiceThumbnail } from "@/features/services/components/service-thumbnail"

function ServiceImage({ service }: { service: PublicService }) {
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">(
    "loading",
  )

  if (!service.imageUrl || status === "failed") {
    return (
      <div className="absolute inset-0 grid place-items-center bg-(--service-preview-background)">
        <Sparkles size={56} strokeWidth={1} aria-hidden="true" />
      </div>
    )
  }

  return (
    <Image
      src={service.imageUrl}
      alt={service.imageAltText || service.name}
      fill
      sizes="(max-width: 1024px) 100vw, (max-width: 1596px) 39vw, 565px"
      unoptimized
      onLoad={() => setStatus("loaded")}
      onError={() => setStatus("failed")}
      className={`bg-(--service-preview-background) object-cover transition-opacity duration-150 motion-reduce:transition-none ${status === "loaded" ? "opacity-100" : "opacity-0"}`}
    />
  )
}

export function LandingServices() {
  const reduceMotion = useReducedMotion()
  const resource = useAsyncResource(
    (signal) => listPublicServices("", 1, signal),
    [],
    {
      fallbackError: "Services are temporarily unavailable.",
    },
  )
  const [selectedIndex, setSelectedIndex] = useState(0)
  const pointerPosition = useRef<{ x: number; y: number } | null>(null)
  const services = resource.data?.services.slice(0, 5) ?? []
  const selected = services[selectedIndex]

  function previewOnPointerMove(
    event: PointerEvent<HTMLAnchorElement>,
    index: number,
  ) {
    const { clientX: x, clientY: y } = event
    const previous = pointerPosition.current
    // Rows can move under a stationary pointer during scrolling.
    if (previous?.x === x && previous.y === y) return
    pointerPosition.current = { x, y }
    if (index !== selectedIndex) setSelectedIndex(index)
  }

  if (resource.loading)
    return (
      <p className="py-10 text-white/75" role="status">
        Loading services…
      </p>
    )
  if (resource.error)
    return (
      <div className="py-10" role="alert">
        <p>{resource.error}</p>
        <button
          type="button"
          onClick={resource.retry}
          className="mt-3 underline hover:text-(color:--landing-highlight)"
        >
          Try again
        </button>
      </div>
    )
  if (!selected)
    return (
      <p className="py-10 text-white/75">
        No services are available right now.
      </p>
    )

  return (
    <div className="mt-[clamp(1.25rem,3vh,2.5rem)] grid grid-cols-[minmax(0,0.39fr)_minmax(0,0.61fr)] items-start gap-x-[clamp(1.5rem,3.3vw,3.5rem)] gap-y-6 max-[1025px]:grid-cols-1">
      <div
        className="min-w-0 min-[1025px]:sticky min-[1025px]:top-[calc(var(--landing-header-height)_+_1rem)] max-[1025px]:order-2"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-(--service-preview-background) text-(color:--landing-highlight) [--service-preview-background:color-mix(in_srgb,white_8%,var(--landing-midnight))] min-[1025px]:max-h-[42vh]">
          {services.map((service) =>
            service.imageUrl ? (
              <ServiceThumbnail
                key={service.imageUrl + service.id}
                src={service.imageUrl}
                visible={service.id === selected.id}
                eager
              />
            ) : null,
          )}
          <ServiceImage key={selected.id} service={selected} />
        </div>
        <p className="mt-7 text-sm text-white/75">{selected.name}</p>
        <p className="mt-2 text-[clamp(17px,1.6vw,21px)] leading-[1.5] tracking-[-0.02em]">
          {selected.description}
        </p>
        <Link
          href={publicServicePath(selected)}
          className="mt-6 inline-flex items-center gap-3 text-sm font-medium hover:text-(color:--landing-highlight) focus-visible:text-(color:--landing-highlight)"
        >
          View service <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <motion.div
        className="flex min-w-0 flex-col gap-[clamp(0.5rem,2.45vh,1.375rem)] max-[1025px]:order-1 max-[1025px]:gap-2"
        role="group"
        aria-label="Choose a service"
        initial={reduceMotion ? false : "hidden"}
        animate={reduceMotion ? "visible" : "hidden"}
        whileInView="visible"
        viewport={{ amount: 0.15 }}
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: reduceMotion ? 0 : 0.12 } },
        }}
      >
        {services.map((service, index) => (
          <motion.div
            key={service.id}
            variants={{
              hidden: { opacity: 0 },
              visible: { opacity: 1 },
            }}
            transition={{ duration: reduceMotion ? 0 : 0.5, ease: "easeOut" }}
          >
            <Link
              href={publicServicePath(service)}
              onPointerMove={(event) => previewOnPointerMove(event, index)}
              onFocus={() => setSelectedIndex(index)}
              className="group flex w-full min-w-0 cursor-pointer items-start gap-4 text-left"
            >
              <span
                className={`pointer-events-none pt-[0.45em] text-xs font-semibold transition-transform duration-500 ease-out group-hover:translate-x-4 group-focus-visible:translate-x-4 motion-reduce:translate-x-0 motion-reduce:transition-none ${selectedIndex === index ? "text-(color:--landing-highlight)" : "text-white/75"}`}
              >
                [{String(index + 1).padStart(2, "0")}]
              </span>
              <span
                className={`pointer-events-none min-w-0 text-[clamp(28px,min(5vw,8vh),68px)] leading-[1.12] font-medium tracking-[-0.055em] [overflow-wrap:anywhere] transition-[color,translate] duration-500 ease-out group-hover:translate-x-2 group-focus-visible:translate-x-2 motion-reduce:translate-x-0 motion-reduce:transition-none ${selectedIndex === index ? "text-(color:--landing-highlight)" : "text-white"}`}
              >
                {service.name}
              </span>
            </Link>
          </motion.div>
        ))}
      </motion.div>
    </div>
  )
}
