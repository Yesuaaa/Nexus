"use client"

import "./landing-reveal.css"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { ArrowUpRight, Menu, X } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { animate, motion, useReducedMotion } from "motion/react"
import type { AnimationPlaybackControls } from "motion/react"
import { Button } from "@/components/ui/button"
import { contactPath } from "@/lib/support-contact"
import { publicContentWidth, publicPaletteClass } from "./landing-layout"
import { publicActionClass } from "./public-button-styles"

const headerClass =
  "relative z-[60] border-b transition-[box-shadow,border-color] duration-300 min-[1025px]:sticky min-[1025px]:top-0 motion-reduce:transition-none"

const navbarClass = [
  "flex h-(--landing-header-height) items-center justify-between gap-2 min-[1025px]:grid min-[1025px]:grid-cols-[1fr_auto_1fr]",
  publicContentWidth,
].join(" ")

const navLinkClass =
  "group flex min-h-11 items-center whitespace-nowrap font-medium hover:text-(color:--landing-action) [&[aria-current]]:text-(color:--landing-action)"

const menuToggleClass = [
  "hidden size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-(--landing-line) bg-transparent text-(color:--landing-ink)",
  "max-[1025px]:flex",
].join(" ")

const mobileNavClass = [
  "grid max-h-[calc(100dvh-var(--landing-header-height))] overflow-y-auto [padding:6px_24px_20px] bg-(--landing-paper) [border-top:1px_solid_var(--landing-line)] min-[1025px]:hidden",
  "[&_a]:justify-between [&_a]:border-b [&_a]:border-(--landing-line) [&_a]:py-4 [&_a]:text-base",
].join(" ")

const pageClass = [
  'relative isolate overflow-clip bg-(--landing-paper) text-(color:--landing-ink) [font-family:var(--font-inter),"Inter_Variable",sans-serif] antialiased selection:bg-(--landing-highlight) selection:text-(color:--landing-ink) [--landing-highlight:#a7e1ff] [--landing-frame-width:1360px]',
  "[container-type:inline-size] [--landing-header-height:92px] max-[1025px]:[--landing-header-height:76px] [--landing-frame-inset:max(0px,calc((100cqw_-_var(--landing-frame-width))_/_2))]",
  'before:absolute before:z-50 before:[inset:0_var(--landing-frame-inset)] before:[content:""] before:pointer-events-none before:[border-inline:1px_solid_var(--landing-line)]',
  "[:where(&)_:where(a)]:text-inherit [:where(&)_:where(a)]:no-underline [:where(&)_:where(a)]:touch-manipulation [:where(&)_:where(a)]:[-webkit-tap-highlight-color:transparent]",
  "[:where(&)_:where(button)]:[font-family:inherit] [:where(&)_:where(button)]:touch-manipulation [:where(&)_:where(button)]:[-webkit-tap-highlight-color:transparent]",
  "[:where(&)_:where(button:disabled)]:cursor-default",
  "[:where(&)_:where(summary)]:touch-manipulation [:where(&)_:where(summary)]:[-webkit-tap-highlight-color:transparent]",
  "[:where(&)_:where(a:focus-visible,button:focus-visible,summary:focus-visible)]:[outline:3px_solid_var(--landing-focus)] [:where(&)_:where(a:focus-visible,button:focus-visible,summary:focus-visible)]:outline-offset-[5px]",
  "[&_[id]]:scroll-mt-27.5",
  "max-[1025px]:[&_[id]]:scroll-mt-6",
  "[:where(&)_:where(h1)]:m-0",
  "[:where(&)_:where(h2)]:m-0 [:where(&)_h2]:text-[clamp(36px,3.5vw,50px)] [:where(&)_h2]:leading-[1.18] [:where(&)_h2]:tracking-[-2px] [:where(&)_h2]:font-medium",
  "[:where(&)_:where(h3)]:m-0",
  "[:where(&)_:where(h4)]:m-0",
  "[:where(&)_:where(p)]:m-0",
  "[:where(&)_h2_>_span:not([data-reveal-mask])]:text-(color:--landing-blue)",
  "max-[851px]:[:where(&)_h2]:text-[38px] max-[851px]:[:where(&)_h2]:tracking-[-1.5px]",
  "max-[761px]:before:hidden",
  "max-[761px]:[:where(&)_h2]:text-[38px] max-[761px]:[:where(&)_h2]:leading-[1.2]",
  "max-[381px]:[:where(&)_h2]:text-[34px]",
  "motion-reduce:[&_*]:animate-none! motion-reduce:[&_*]:transition-none!",
  "motion-reduce:[&_*::before]:animate-none! motion-reduce:[&_*::before]:transition-none!",
  "motion-reduce:[&_*::after]:animate-none! motion-reduce:[&_*::after]:transition-none!",
].join(" ")

const catalogPaletteClass =
  "[--landing-paper:var(--background)] [--landing-ink:#121214] [--landing-blue:#2f5bff] [--landing-action:#203f8c] [--landing-focus:var(--landing-blue)] [--landing-muted:color-mix(in_srgb,var(--landing-ink)_66%,var(--landing-paper))] [--landing-line:color-mix(in_srgb,var(--landing-ink)_16%,var(--landing-paper))]"

const marqueeHeadingClass = [
  "max-w-[760px] mx-auto px-8 text-center",
  "[&>_p:first-child]:text-(color:--landing-ink) [&>_p:first-child]:text-[16px] [&>_p:first-child]:font-medium [&>_p:first-child]:leading-[1.7]",
  "max-[761px]:px-7",
  "max-[761px]:[&>_p:first-child]:text-[15px]",
].join(" ")

const marqueeDescriptionClass = [
  "max-w-[590px] [margin:13px_auto_0] text-(color:--landing-muted) text-[14px] leading-[1.85] text-pretty",
  "max-[761px]:text-[13px]",
].join(" ")

const marqueeClass = [
  "max-w-[1264px] [margin:38px_auto_0] overflow-hidden [mask-image:linear-gradient(_90deg,transparent,#000_6%,#000_94%,transparent_)]",
  "focus-visible:[outline:2px_solid_var(--landing-blue)] focus-visible:outline-offset-[6px]",
  "max-[761px]:mt-6",
  "motion-reduce:overflow-x-auto motion-reduce:[mask-image:none]",
].join(" ")

const marqueeItemClass = [
  "inline-flex shrink-0 items-center justify-between gap-12.5 min-h-17.5 px-6.5 text-(color:--landing-ink) text-[24px] font-medium tracking-[-0.7px] [transition:color_300ms]",
  "hover:text-(color:--landing-blue)",
  "max-[761px]:min-h-14.5 max-[761px]:gap-8 max-[761px]:px-5 max-[761px]:text-[20px]",
].join(" ")

const navigation = [
  { label: "Home", href: "/" },
  { label: "Projects", href: "/explore/projects" },
  { label: "Services", href: "/explore/services" },
  { label: "About", href: "/about" },
]

export function LandingContactLink({
  children,
  className,
}: {
  children: ReactNode
  className: string
}) {
  const pathname = usePathname()
  const hasContactBanner =
    pathname === "/about" ||
    pathname === "/explore/projects" ||
    /^\/explore\/services(?:\/[^/]+)?$/.test(pathname)
  return (
    <Link
      href={hasContactBanner ? "#contact" : contactPath}
      className={className}
    >
      {children}
    </Link>
  )
}

function RollingLabel({ children }: { children: string }) {
  return (
    <span className="block overflow-hidden leading-[1.4]">
      <span className="relative block duration-300 ease-out motion-safe:group-hover:-translate-y-full motion-safe:group-hover:transition-transform motion-safe:group-focus-visible:-translate-y-full motion-safe:group-focus-visible:transition-transform">
        {children}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-full left-0 select-none"
        >
          {children}
        </span>
      </span>
    </span>
  )
}

export function LandingHeader() {
  const pathname = usePathname()
  const isServicesCatalog = pathname === "/explore/services"
  const isProjectsPage =
    pathname === "/explore/projects" ||
    pathname.startsWith("/explore/projects/")
  const isServiceDetail = pathname.startsWith("/explore/services/")
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  const currentPage = (href: string) => {
    if (pathname === href) return "page"
    if (pathname.startsWith(`${href}/`)) return "location"
  }

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 0)
    const frame = window.requestAnimationFrame(update)
    window.addEventListener("scroll", update, { passive: true })
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener("scroll", update)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false)
        document.getElementById("landing-menu-toggle")?.focus()
      }
    }
    window.addEventListener("keydown", closeOnEscape)
    return () => window.removeEventListener("keydown", closeOnEscape)
  }, [menuOpen])

  return (
    <header
      data-services-hero-navbar
      className={`${headerClass} ${publicPaletteClass} border-(--landing-line) bg-(--landing-paper) text-(color:--landing-ink) ${isServiceDetail ? "transition-none!" : ""} ${scrolled || isServicesCatalog || isServiceDetail ? "shadow-[0_4px_16px_rgb(7_15_31_/_6%)]" : ""}`}
    >
      <div className={navbarClass}>
        <Link
          href="/"
          className="inline-flex w-fit shrink-0 items-center gap-2 text-(color:--landing-ink) sm:gap-3"
          aria-label="EXP Digital Solutions home"
        >
          <Image
            src="/auth/exp-logo.svg"
            alt=""
            width={104}
            height={38}
            loading="eager"
            className={
              isProjectsPage
                ? "h-auto w-[clamp(3.25rem,10vw,5rem)]"
                : "h-auto w-[clamp(3.25rem,10vw,6.5rem)]"
            }
          />
          {isProjectsPage && (
            <span className="hidden text-[0.8125rem] leading-none font-bold tracking-tight sm:block">
              Digital
              <br />
              Solutions
            </span>
          )}
        </Link>
        <nav
          className="hidden items-center gap-[clamp(1.75rem,2.85vw,3.5rem)] text-base min-[1025px]:flex"
          aria-label="Main navigation"
        >
          {navigation.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              className={navLinkClass}
              aria-current={currentPage(href)}
            >
              <RollingLabel>{label}</RollingLabel>
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center justify-end gap-2 min-[1025px]:gap-[clamp(1.25rem,1.8vw,2.125rem)]">
          <Link
            href="/login"
            className={`${navLinkClass} hidden text-base text-(color:--landing-action) min-[1025px]:flex`}
          >
            <RollingLabel>Log in</RollingLabel>
          </Link>
          <Button
            asChild
            className={`${publicActionClass} min-h-11 gap-2 px-3 py-2.5 text-sm min-[1025px]:gap-5 min-[1025px]:px-5 min-[1025px]:py-3.25 min-[1025px]:text-base`}
          >
            <Link
              href={isProjectsPage ? "/explore/services" : "/register"}
              onClick={() => setMenuOpen(false)}
            >
              {isProjectsPage ? "Start a project" : "Sign up"}
              {!isProjectsPage && <ArrowUpRight size={16} aria-hidden="true" />}
            </Link>
          </Button>
          <button
            id="landing-menu-toggle"
            className={menuToggleClass}
            type="button"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-nav"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav
          id="landing-mobile-nav"
          className={mobileNavClass}
          aria-label="Mobile navigation"
        >
          {[...navigation, { label: "Log in", href: "/login" }].map(
            ({ label, href }) => (
              <Link
                key={href}
                href={href}
                className={navLinkClass}
                aria-current={currentPage(href)}
                onClick={() => setMenuOpen(false)}
              >
                <RollingLabel>{label}</RollingLabel>
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            ),
          )}
        </nav>
      )}
    </header>
  )
}

export function LandingMotion({
  children,
  className = "",
  home = false,
}: {
  children: ReactNode
  className?: string
  home?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  const pathname = usePathname()

  useEffect(() => {
    const element = root.current
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
    if (preference.matches || !element || !("IntersectionObserver" in window))
      return

    const animations = new Set<AnimationPlaybackControls>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          observer.unobserve(entry.target)
          if (entry.target.hasAttribute("data-scroll-reveal")) {
            entry.target.removeAttribute("data-reveal-pending")
            entry.target.setAttribute("data-revealed", "")
            continue
          }
          const animation = animate(
            entry.target,
            {
              opacity: [0.35, 1],
              transform: ["translateY(26px)", "translateY(0)"],
            },
            {
              duration: 0.75,
              ease: [0.22, 1, 0.36, 1],
              onComplete: () => {
                animation.cancel()
                animations.delete(animation)
              },
            },
          )
          animations.add(animation)
        }
      },
      { threshold: 0.1 },
    )

    const targets = element.querySelectorAll(
      "[data-reveal], [data-scroll-reveal]:not([data-revealed])",
    )
    targets.forEach((node) => {
      if (node.hasAttribute("data-scroll-reveal"))
        node.setAttribute("data-reveal-pending", "")
      observer.observe(node)
    })
    const clearPending = () =>
      targets.forEach((node) => node.removeAttribute("data-reveal-pending"))
    const stopMotion = () => {
      if (!preference.matches) return
      clearPending()
      observer.disconnect()
      animations.forEach((animation) => animation.cancel())
      animations.clear()
    }
    preference.addEventListener("change", stopMotion)

    return () => {
      clearPending()
      observer.disconnect()
      animations.forEach((animation) => animation.cancel())
      preference.removeEventListener("change", stopMotion)
    }
  }, [pathname])

  return (
    <div
      ref={root}
      className={`${pageClass} ${home ? `${publicPaletteClass} [--landing-paper:#f1f6f8]` : catalogPaletteClass} ${className}`}
      data-landing-page
    >
      {children}
    </div>
  )
}

export function PinnedHero({ children }: { children: ReactNode }) {
  const heroRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const hero = heroRef.current
    const content = contentRef.current
    if (!hero || !content) return

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
    const desktop = window.matchMedia("(min-width: 1025px)")
    let frame = 0

    const updateParallax = () => {
      frame = 0
      if (preference.matches || !desktop.matches) {
        content.style.transform = ""
        return
      }
      const curtain = hero.nextElementSibling
      if (!curtain) return
      const heroBounds = hero.getBoundingClientRect()
      const covered = Math.max(
        0,
        Math.min(
          1,
          (heroBounds.bottom - curtain.getBoundingClientRect().top) /
            heroBounds.height,
        ),
      )
      content.style.transform = `translateY(${-32 * covered}px)`
    }
    const scheduleParallax = () => {
      if (!frame) frame = window.requestAnimationFrame(updateParallax)
    }

    const updatePosition = () => {
      if (!desktop.matches) {
        hero.style.removeProperty("--hero-sticky-top")
        content.style.transform = ""
        return
      }
      const headerHeight = parseFloat(
        getComputedStyle(hero).getPropertyValue("--landing-header-height"),
      )
      const availableHeight =
        window.visualViewport?.height ?? window.innerHeight
      hero.style.setProperty(
        "--hero-sticky-top",
        `${Math.min(headerHeight || 0, availableHeight - hero.offsetHeight)}px`,
      )
      scheduleParallax()
    }
    const observer = new ResizeObserver(updatePosition)
    observer.observe(hero)
    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", scheduleParallax, { passive: true })
    preference.addEventListener("change", scheduleParallax)
    desktop.addEventListener("change", updatePosition)
    window.visualViewport?.addEventListener("resize", updatePosition)
    updatePosition()

    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(frame)
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", scheduleParallax)
      preference.removeEventListener("change", scheduleParallax)
      desktop.removeEventListener("change", updatePosition)
      window.visualViewport?.removeEventListener("resize", updatePosition)
    }
  }, [])

  return (
    <div
      ref={heroRef}
      data-pinned-hero
      className="relative z-0 min-[1025px]:sticky min-[1025px]:top-(--hero-sticky-top,0px) motion-reduce:relative motion-reduce:top-auto"
    >
      <div ref={contentRef}>{children}</div>
    </div>
  )
}

const expertise = [
  "Brand strategy",
  "Creative content",
  "Digital campaigns",
  "Web experiences",
  "Visual storytelling",
  "Customer experience",
]

export function ServiceMarquee({
  heading = "The right expertise. A connected approach.",
  description = "From a first impression to a lasting connection, bring your ideas into focus with creative and digital services that work together.",
  items = expertise,
  label = "Creative and digital expertise",
  headingId = "converyn-expertise-heading",
  emptyMessage = "Nothing to showcase yet.",
  inline = false,
}: {
  heading?: string
  description?: string
  items?: readonly string[]
  label?: string
  headingId?: string
  emptyMessage?: string
  inline?: boolean
}) {
  const reduceMotion = useReducedMotion()
  const loop = items.length > 1 && !reduceMotion
  return (
    <section
      className={
        inline
          ? `${publicContentWidth} grid items-center gap-4 py-8 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-8 sm:py-12`
          : "[padding:48px_0_54px] [border-block:1px_solid_var(--landing-line)] max-[761px]:[padding-block:36px_38px]"
      }
      aria-labelledby={headingId}
    >
      {inline ? (
        <p
          id={headingId}
          data-scroll-reveal="fade"
          className="text-base leading-tight font-medium text-(color:--landing-muted) sm:max-w-32 max-[761px]:text-[15px]"
        >
          {heading}
        </p>
      ) : (
        <div className={marqueeHeadingClass}>
          <p id={headingId} data-scroll-reveal="fade">
            {heading}
          </p>
          <p data-scroll-reveal="fade" className={marqueeDescriptionClass}>
            {description}
          </p>
        </div>
      )}
      {items.length === 0 ? (
        <p
          className={`text-sm leading-6 text-(color:--landing-muted) ${inline ? "" : "mt-6 px-7 text-center"}`}
        >
          {emptyMessage}
        </p>
      ) : (
        <div
          className={
            inline
              ? "@container min-w-0 overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--landing-focus) motion-reduce:overflow-x-auto"
              : marqueeClass
          }
          tabIndex={0}
          role="group"
          aria-label={label}
        >
          {/* Two copies scroll left by half their width, so the loop is seamless. */}
          <motion.div
            className="flex w-[max-content] motion-reduce:transform-none!"
            animate={
              loop
                ? { transform: ["translateX(0%)", "translateX(-50%)"] }
                : { transform: "none" }
            }
            transition={
              loop
                ? { duration: 50, ease: "linear", repeat: Infinity }
                : { duration: 0 }
            }
          >
            {(items.length > 1 ? [0, 1] : [0]).map((copy) => (
              <div
                className={`flex shrink-0 motion-reduce:[&[aria-hidden="true"]]:hidden ${inline ? "min-w-[100cqw] items-center justify-around" : ""}`}
                key={copy}
                aria-hidden={copy === 1 ? true : undefined}
              >
                {items.map((service) => (
                  <span
                    className={
                      inline
                        ? `${marqueeItemClass} justify-center text-center whitespace-nowrap`
                        : marqueeItemClass
                    }
                    key={service}
                  >
                    {service}
                  </span>
                ))}
              </div>
            ))}
          </motion.div>
        </div>
      )}
    </section>
  )
}
