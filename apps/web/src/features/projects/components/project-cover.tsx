import type { ReactNode } from "react"
import Image from "next/image"
import { cn } from "@/lib/utils"

export type ProjectWipeDirection = "previous" | "next"

export function ProjectCover({
  as: Frame = "div",
  image,
  sizes,
  className,
  imageClassName,
  children,
}: {
  as?: "div" | "span"
  image: string
  sizes: string
  className: string
  imageClassName?: string
  children?: ReactNode
}) {
  return (
    <Frame
      className={cn(
        "relative block overflow-hidden bg-(--landing-line)",
        className,
      )}
    >
      <Image
        src={image}
        alt=""
        fill
        sizes={sizes}
        unoptimized={image.startsWith("https://")}
        className={cn(
          "object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.045] motion-safe:group-focus-visible:scale-[1.045]",
          imageClassName,
        )}
      />
      {children}
    </Frame>
  )
}

export function ProjectCoverWipe({
  direction,
  onComplete,
}: {
  direction: ProjectWipeDirection
  onComplete?: () => void
}) {
  return (
    <span
      aria-hidden="true"
      data-project-cover-wipe={direction}
      className="pointer-events-none absolute inset-0 bg-(--landing-blue) motion-reduce:opacity-0"
      onAnimationEnd={onComplete}
    />
  )
}
