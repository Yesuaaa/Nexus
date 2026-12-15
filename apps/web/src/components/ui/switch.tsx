"use client"

import { useRef, type ComponentProps } from "react"

export function Switch({
  mixed = false,
  onChange,
  ...props
}: Omit<ComponentProps<"input">, "type" | "role" | "className"> & {
  mixed?: boolean
}) {
  const thumbRef = useRef<HTMLSpanElement>(null)
  const animationRef = useRef<Animation | null>(null)
  return (
    <span className="relative inline-flex shrink-0">
      <input
        {...props}
        type="checkbox"
        role={mixed ? "checkbox" : "switch"}
        aria-checked={mixed ? "mixed" : props.checked}
        onChange={(event) => {
          onChange?.(event)
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
            return
          animationRef.current?.cancel()
          animationRef.current =
            thumbRef.current?.animate(
              [{ scale: "1 1" }, { scale: "1.15 1" }, { scale: "1 1" }],
              { duration: 200, easing: "ease-in-out" },
            ) ?? null
        }}
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className={`inline-flex h-6 w-10 items-center rounded-full p-1 transition-colors peer-checked:bg-[var(--portal-brand,#203f8c)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--portal-ring,#294a9b)] peer-disabled:opacity-60 peer-checked:[&>span]:translate-x-4 ${mixed ? "justify-center bg-[#617bc4]" : "bg-[var(--portal-control-track,#cbd5e3)]"}`}
      >
        <span
          ref={thumbRef}
          className={
            mixed
              ? "h-0.5 w-2 rounded-full bg-white"
              : "size-4 rounded-full bg-white transition-transform duration-200 ease-out motion-reduce:transition-none"
          }
        />
      </span>
    </span>
  )
}
