export const focusOutline =
  "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#27c5db]"
export { formFieldClass as fieldClass } from "@/components/ui/form-control-styles"
export const labelClass = "text-[13px] font-bold uppercase text-foreground"
export const navLinkClass =
  "group relative inline-flex h-8 min-w-[70px] items-center justify-center rounded-full px-2.5 text-[13px] font-semibold no-underline transition-colors duration-150 max-[420px]:min-w-[64px] max-[420px]:px-2 max-[420px]:text-xs motion-reduce:transition-none " +
  focusOutline
export const selectedNavClass = "text-white"
export const idleNavClass =
  "text-[#526893] hover:bg-background/70 hover:text-[#213f8c]"
const authDesktopGutter =
  "min-[850px]:[--auth-gutter:clamp(1.25rem,1.8vw,2.25rem)] min-[850px]:px-(--auth-gutter)"

export const clientAuthColumns = `min-[850px]:grid-cols-[minmax(0,52fr)_minmax(400px,48fr)] ${authDesktopGutter}`

export const staffAuthColumns = `w-full min-[850px]:grid-cols-[minmax(400px,48fr)_minmax(0,52fr)] ${authDesktopGutter}`
