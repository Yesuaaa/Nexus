"use client"

import Image from "next/image"
import Link from "next/link"
import { useState } from "react"
import { useCardImageReveal } from "@/components/ui/use-card-image-reveal"
import { LoaderCircle, Plus } from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { FloatingIcon } from "@/components/ui/floating-icon"
import { useRadialHoverFill } from "@/components/ui/use-radial-hover-fill"
import { useHoverLabel } from "@/components/ui/use-hover-label"
import { cn } from "@/lib/utils"
import type { Service } from "../api/services-api"
import { ServiceIcon } from "./service-icon"
import { serviceCardSurface } from "./service-card-styles"
import { ServiceThumbnail } from "./service-thumbnail"

type CardService = { name: string; iconKey: string; imageUrl: string | null }

type ServiceCardProps =
  | {
      service: Service
      onSelect: (service: Service) => void
      /** The service is being opened. */
      busy?: boolean
      href?: never
    }
  | { service: CardService; href: string; onSelect?: never; busy?: never }

export function ServiceCard(props: ServiceCardProps) {
  const { service } = props
  const { imageUrl } = service
  const [loadedImage, setLoadedImage] = useState<string | null>(null)
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const hasImage = Boolean(imageUrl && imageUrl !== failedImage)
  const {
    cardRef,
    fillRef,
    contentRef,
    showFill: showRadialFill,
    hideFill: hideRadialFill,
  } = useRadialHoverFill<HTMLSpanElement>()
  const {
    labelRef: nameRef,
    show: showServiceName,
    restore: restoreServiceName,
  } = useHoverLabel(service.name)

  const {
    revealRef: imageRevealRef,
    showReveal,
    hideReveal,
  } = useCardImageReveal(cardRef, 1.03)

  function showFill(clientX?: number, clientY?: number) {
    if (hasImage) showReveal(clientX, clientY)
    else showRadialFill(clientX, clientY)
    showServiceName()
  }

  function hideFill() {
    if (hasImage) hideReveal()
    else hideRadialFill()
    restoreServiceName()
  }

  const content = (
    <span ref={cardRef} className="absolute inset-0 block">
      {hasImage && imageUrl ? (
        <span
          ref={imageRevealRef}
          className="pointer-events-none absolute inset-0 origin-center [clip-path:circle(0px_at_50%_50%)]"
          aria-hidden="true"
        >
          <ServiceThumbnail key={imageUrl} src={imageUrl} />
          <Image
            src={imageUrl}
            alt=""
            fill
            sizes="(max-width: 560px) 100vw, (max-width: 1080px) 50vw, 25vw"
            className={cn(
              "bg-[#294c96] object-cover transition-opacity duration-150 motion-reduce:transition-none",
              loadedImage === imageUrl ? "opacity-100" : "opacity-0",
            )}
            unoptimized={Boolean(props.href)}
            onLoad={() => setLoadedImage(imageUrl)}
            onError={() => setFailedImage(imageUrl)}
          />
          <span className="absolute inset-0 bg-[rgb(12_31_76_/_45%)]" />
        </span>
      ) : (
        <span
          className="absolute inset-0 bg-[linear-gradient(145deg,transparent_40%,rgb(20_54_129_/_42%))]"
          aria-hidden="true"
        />
      )}

      <span
        ref={fillRef}
        className="pointer-events-none absolute z-10 rounded-full bg-white"
        aria-hidden="true"
      />

      <span
        ref={contentRef}
        className="relative z-20 flex h-full min-w-0 flex-col p-6 text-white max-[560px]:p-5"
      >
        <FloatingIcon
          variant="service"
          className="grid size-14 shrink-0 place-items-center rounded-2xl border-2 border-current bg-[rgb(22_48_105_/_10%)] max-[560px]:size-12"
          aria-hidden="true"
        >
          <ServiceIcon iconKey={service.iconKey} />
        </FloatingIcon>

        <span className="mt-auto flex min-w-0 items-end justify-between gap-4">
          <span
            ref={nameRef}
            className="line-clamp-3 min-w-0 text-[clamp(17px,1.35vw,21px)] leading-[1.3] font-bold tracking-[-0.025em]"
          >
            {service.name}
          </span>
          <span
            className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-current bg-[rgb(22_48_105_/_10%)]"
            aria-hidden="true"
          >
            {props.busy ? (
              <LoaderCircle
                size={22}
                strokeWidth={1.8}
                className="animate-spin motion-reduce:animate-none"
              />
            ) : (
              <Plus size={22} strokeWidth={1.8} />
            )}
          </span>
        </span>
      </span>
    </span>
  )
  const className = cn(
    "group relative aspect-square w-full cursor-pointer overflow-hidden border-0 p-0 text-left transition-shadow duration-300 hover:shadow-[0_14px_34px_rgb(26_58_128_/_22%)] motion-reduce:transition-none",
    serviceCardSurface,
    focusRing,
  )
  const interaction = {
    onMouseEnter: (event: React.MouseEvent<HTMLElement>) =>
      showFill(event.clientX, event.clientY),
    onMouseLeave: hideFill,
    onFocus: () => showFill(),
    onBlur: hideFill,
  }

  if (props.onSelect === undefined) {
    return (
      <Link
        href={props.href}
        aria-label={`View details for ${service.name}`}
        className={cn(className, "block")}
        {...interaction}
      >
        {content}
      </Link>
    )
  }
  const { onSelect, service: selectedService, busy } = props
  return (
    <button
      type="button"
      aria-label={`Explore ${service.name}`}
      aria-busy={busy || undefined}
      className={className}
      onClick={() => onSelect(selectedService)}
      {...interaction}
    >
      {content}
    </button>
  )
}
