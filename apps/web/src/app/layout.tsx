import type { Metadata } from "next"
import type { ReactNode } from "react"
import localFont from "next/font/local"
import { headers } from "next/headers"
import { AuthProvider } from "@/features/auth/providers/auth-provider"
import { IconButtonTooltips } from "@/components/ui/icon-button-tooltips"
import "../fonts.css"
import "../index.css"

// Preload the existing local Latin font and use a metric-adjusted fallback.
// Fontsource's other Unicode subsets remain available for user-entered names.
const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  preload: true,
  variable: "--font-inter",
  fallback: ["Inter Variable", "Arial"],
})

export const metadata: Metadata = {
  title: "EXP Digital Solutions",
  description: "Sign in or create your EXP Digital Solutions account.",
  icons: {
    icon: "/favicon.svg?v=exp",
  },
}

export const dynamic = "force-dynamic"

const portalLoadingAppearance = `try{if(sessionStorage.getItem("nexus.auth.token")?.trim()&&sessionStorage.getItem("nexus.portal.appearance")==="dark")document.documentElement.dataset.portalLoadingAppearance="dark"}catch{}`
const skipLandingIntroOnReload = `if(location.pathname==="/"&&performance.getEntriesByType("navigation")[0]?.type==="reload")document.documentElement.dataset.skipLandingIntro=""`

export default async function RootLayout({
  children,
}: {
  children: ReactNode
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: portalLoadingAppearance }}
        />
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: skipLandingIntroOnReload }}
        />
      </head>
      <body suppressHydrationWarning>
        <AuthProvider>{children}</AuthProvider>
        <IconButtonTooltips />
      </body>
    </html>
  )
}
