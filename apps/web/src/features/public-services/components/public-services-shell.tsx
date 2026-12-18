import type { ReactNode } from "react"
import "./public-services-shell.css"
import localFont from "next/font/local"
import {
  LandingHeader,
  LandingMotion,
} from "@/features/landing/components/landing-interactions"
import { LandingFooter } from "@/features/landing/components/landing-footer"
import { LandingSmoothScroll } from "@/features/landing/components/landing-smooth-scroll"

const sora = localFont({
  src: "../../../../public/font/Sora/Sora-VariableFont_wght.ttf",
  variable: "--font-public-heading",
  display: "swap",
})

const mainClass = [
  "public-services-main mx-auto min-h-[60vh] max-w-[1360px] px-12 pt-14 pb-8 max-[1101px]:px-8 max-[761px]:px-6 max-[760px]:pt-[35px] max-[760px]:pb-0",
  "[--catalog-ink:#121214] [--catalog-paper:#f2f1ee] [--catalog-blue:#2f5bff] [--catalog-muted:#606068] [--catalog-line:#d7d6d2] text-(color:--catalog-ink)",
  "[&>*]:scroll-mt-27.5 [&_a]:no-underline [&_button]:cursor-pointer [&_button:disabled]:cursor-default",
  "[&_:is(button,input,select,textarea)]:[font-family:inherit]",
  "[&_:is(h1,h2,h3)]:[font-family:var(--font-public-heading),sans-serif]",
  "[&_:where(h1)]:mt-6 [&_:where(h1)]:mb-[22px] [&_:where(h1)]:text-[clamp(36px,5vw,66px)] [&_:where(h1)]:leading-[1.1] [&_:where(h1)]:font-medium [&_:where(h1)]:tracking-[-2.6px] [&_:where(h1)]:[overflow-wrap:anywhere]",
  "max-[760px]:[&_:where(h1)]:text-[43px] max-[760px]:[&_:where(h1)]:tracking-[-1.8px] max-[540px]:[&_:where(h1)]:text-[38px]",
].join(" ")

export function PublicServicesShell({
  children,
  hideFrame = false,
}: {
  children: ReactNode
  hideFrame?: boolean
}) {
  return (
    <LandingMotion
      className={`public-services-services-root ${hideFrame ? "before:hidden" : ""}`}
    >
      <LandingSmoothScroll />
      <a
        href="#public-main"
        className="fixed -top-[70px] left-5 z-100 bg-[#f2f1ee] p-3 text-[#121214] focus:top-[15px]"
      >
        Skip to content
      </a>
      <LandingHeader />
      <main id="public-main" className={`${mainClass} ${sora.variable}`}>
        {children}
      </main>
      <LandingFooter />
    </LandingMotion>
  )
}
