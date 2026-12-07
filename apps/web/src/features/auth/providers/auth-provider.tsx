"use client"

import { useSyncExternalStore, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import dynamic from "next/dynamic"
import {
  subscribeToasts,
  getToastSnapshot,
  getServerToastSnapshot,
} from "@/lib/toast"

const ToastViewport = dynamic(
  () =>
    import("../components/toast-viewport").then(
      (module) => module.ToastViewport,
    ),
  { ssr: false },
)

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const showToasts = useSyncExternalStore(
    subscribeToasts,
    getToastSnapshot,
    getServerToastSnapshot,
  )
  return (
    <div className="contents">
      <div
        className={
          pathname === "/login" || pathname === "/register"
            ? "auth-toast-region"
            : undefined
        }
      >
        {showToasts && <ToastViewport />}
      </div>
      {children}
    </div>
  )
}
