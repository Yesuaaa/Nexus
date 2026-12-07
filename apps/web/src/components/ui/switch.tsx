import type { ComponentProps } from "react"

export function Switch({
  mixed = false,
  ...props
}: Omit<ComponentProps<"input">, "type" | "role" | "className"> & {
  mixed?: boolean
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <input
        {...props}
        type="checkbox"
        role={mixed ? "checkbox" : "switch"}
        aria-checked={mixed ? "mixed" : props.checked}
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className={`inline-flex h-6 w-10 items-center rounded-full p-1 transition-colors peer-checked:bg-[var(--portal-brand,#203f8c)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--portal-ring,#294a9b)] peer-disabled:opacity-60 peer-checked:[&>span]:translate-x-4 ${mixed ? "justify-center bg-[#617bc4]" : "bg-[var(--portal-control-track,#cbd5e3)]"}`}
      >
        <span
          className={
            mixed
              ? "h-0.5 w-2 rounded-full bg-white"
              : "size-4 rounded-full bg-white transition-transform motion-reduce:transition-none"
          }
        />
      </span>
    </span>
  )
}
