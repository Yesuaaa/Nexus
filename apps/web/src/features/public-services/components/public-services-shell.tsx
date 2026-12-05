import type { ReactNode } from "react"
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
      <style>{shellStyles}</style>
      <LandingSmoothScroll />
      <a href="#public-main" className="public-services-skip-link">
        Skip to content
      </a>
      <LandingHeader />
      <main
        id="public-main"
        className={`public-services-main ${sora.variable} !px-12 max-[1101px]:!px-8 max-[761px]:!px-6 [&_h1]:[font-family:var(--font-public-heading),sans-serif] [&_h2]:[font-family:var(--font-public-heading),sans-serif] [&_h3]:[font-family:var(--font-public-heading),sans-serif]`}
      >
        {children}
      </main>
      <LandingFooter />
    </LandingMotion>
  )
}

const shellStyles = `
.public-services-main {
  --catalog-ink: #121214;
  --catalog-paper: #f2f1ee;
  --catalog-blue: #2f5bff;
  --catalog-muted: #606068;
  --catalog-line: #d7d6d2;
  color: var(--catalog-ink);
}
.public-services-services-root:has([data-services-hero-destination]) {
  background-color: #fff;
}
.public-services-services-root:has([data-services-hero-destination])::before {
  display: none;
}
.public-services-main {
  max-width: 1360px;
  margin: 0 auto;
  padding: 56px 48px 32px;
  min-height: 60vh;
}
.public-services-main a {
  text-decoration: none;
}
.public-services-main a:focus-visible,
.public-services-main button:focus-visible,
.public-services-main input:focus-visible,
.public-services-main textarea:focus-visible,
.public-services-main select:focus-visible {
  outline: 3px solid var(--catalog-blue);
  outline-offset: 3px;
}
.public-services-main button,
.public-services-main input,
.public-services-main select,
.public-services-main textarea {
  font-family: inherit;
}
.public-services-main button {
  cursor: pointer;
}
.public-services-main button:disabled {
  cursor: default;
  opacity: 0.5;
}
.public-services-skip-link {
  position: fixed;
  top: -70px;
  left: 20px;
  z-index: 100;
  background: #f2f1ee;
  padding: 12px;
  color: #121214;
}
.public-services-skip-link:focus {
  top: 15px;
}
.public-services-back {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--catalog-muted);
}
.public-services-back:hover {
  color: var(--catalog-blue);
}
.public-services-main h1 {
  margin: 24px 0 22px;
  font-size: clamp(36px, 5vw, 66px);
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -2.6px;
  overflow-wrap: anywhere;
}
.public-services-main h1 > span {
  color: var(--catalog-blue);
}
.public-services-main:has(> [data-pinned-hero] [data-projects-hero-destination]) {
  padding-top: 0;
}
.public-services-main .public-services-primary,
.public-services-main .public-services-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  min-height: 46px;
  padding: 12px 19px;
  border: 1px solid var(--catalog-ink);
  border-radius: 4px;
  font-size: 12px;
  font-weight: 500;
  transition:
    background 250ms,
    color 250ms;
}
.public-services-main .public-services-primary {
  background: var(--landing-action);
  border-color: var(--landing-action);
  color: #fff;
}
.public-services-main .public-services-primary:hover:not(:disabled),
.public-services-main .public-services-primary:focus-visible {
  background: transparent;
  color: var(--landing-action);
}
.public-services-main .public-services-secondary {
  color: var(--catalog-ink);
  background: transparent;
}
.public-services-main .public-services-secondary:hover:not(:disabled) {
  color: var(--catalog-paper);
  background: var(--catalog-ink);
}
.public-services-small {
  font-size: 12px;
  line-height: 1.85;
  color: var(--catalog-muted);
}

@media (max-width: 1000px) {
  .public-services-main {
    padding-inline: 30px;
  }
}
@media (max-width: 760px) {
  .public-services-main {
    padding: 35px 24px 0;
  }
  .public-services-main h1 {
    font-size: 43px;
    letter-spacing: -1.8px;
  }
}
@media (max-width: 540px) {
  .public-services-main h1 {
    font-size: 38px;
  }
}

/* Match the client service cards with a cobalt base and circular hover reveal. */
`
