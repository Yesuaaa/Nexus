import { ViewTransition, type ReactNode } from "react"

/**
 * The portal keys this boundary by pathname so it enters and exits on route
 * changes. Explicitly tagged links can reverse the default forward motion.
 * Keyframes live in src/index.css.
 */
const directional = {
  "nav-forward": "nav-forward",
  "nav-back": "nav-back",
  default: "nav-forward",
}

export function ModuleTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={directional} exit={directional} default="none">
      {children}
    </ViewTransition>
  )
}
