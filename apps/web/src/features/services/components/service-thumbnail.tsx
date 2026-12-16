"use client"

import Image from "next/image"
import { useState } from "react"
import { cn } from "@/lib/utils"

export function ServiceThumbnail({
  src,
  visible = true,
  eager = false,
}: {
  src: string
  visible?: boolean
  eager?: boolean
}) {
  const [loaded, setLoaded] = useState(false)

  return (
    <Image
      src={src}
      alt=""
      width={16}
      height={12}
      loading={eager ? "eager" : "lazy"}
      fetchPriority="low"
      onLoad={() => setLoaded(true)}
      style={{ filter: "blur(6px)" }}
      className={cn(
        "pointer-events-none absolute inset-0 size-full scale-110 object-cover",
        loaded && visible ? "opacity-100" : "opacity-0",
      )}
    />
  )
}
