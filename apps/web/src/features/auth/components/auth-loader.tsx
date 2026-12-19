import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react"
import {
  animate,
  easeInOut,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from "motion/react"
import { ConverynLogoReveal, expWordmark } from "./converyn-logo-reveal"

const cutAngle = 47
const cutSlope = Math.tan((cutAngle * Math.PI) / 180)
const separationStart = 0.4
const panels = [
  { side: "left", direction: [-1, 0], edge: [-1, -cutSlope, -1, cutSlope] },
  { side: "right", direction: [1, 0], edge: [1, -cutSlope, 1, cutSlope] },
  {
    side: "top",
    direction: [0, -1],
    edge: [-1 / cutSlope, -1, 1 / cutSlope, -1],
  },
  {
    side: "bottom",
    direction: [0, 1],
    edge: [-1 / cutSlope, 1, 1 / cutSlope, 1],
  },
] as const

function RevealPanel({
  panel,
  viewportDiagonal,
  separation,
}: {
  panel: (typeof panels)[number]
  viewportDiagonal: MotionValue<number>
  separation: MotionValue<number>
}) {
  const [dx, dy] = panel.direction
  const path = useTransform(() => {
    // Extend each triangle beyond the viewport so only its cut edges are visible.
    const reach = viewportDiagonal.get() * 2
    const [x1, y1, x2, y2] = panel.edge
    return `M 0 0 L ${x1 * reach} ${y1 * reach} L ${x2 * reach} ${y2 * reach} Z`
  })
  const x = useTransform(() => separation.get() * dx)
  const y = useTransform(() => separation.get() * dy)

  return (
    <motion.path
      data-x-panel={panel.side}
      d={path}
      fill="white"
      style={{ x, y }}
    />
  )
}

type ConverynPageLoaderProps = {
  pageRef: RefObject<HTMLDivElement | null>
  progress: MotionValue<number>
  playing: boolean
  onExited: () => void
}

export function ConverynPageLoader({
  pageRef,
  progress,
  playing,
  onExited,
}: ConverynPageLoaderProps) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const maskId = useId()
  const [logoReady, setLogoReady] = useState(false)
  const finishLogo = useCallback(() => setLogoReady(true), [])
  const viewportDiagonal = useMotionValue(0)
  const expansion = useTransform(progress, [0, 0.37], [0, 1], {
    ease: [easeInOut],
  })
  const lineScale = useTransform(
    () => 1 + expansion.get() * (viewportDiagonal.get() / 36),
  )
  const strokeWidth = useTransform(progress, [0, 0.18], [0, 3], {
    ease: [easeInOut],
  })
  const intactCover = useTransform(progress, (value) =>
    value < separationStart ? 1 : 0,
  )
  const panelProgress = useTransform(progress, [separationStart, 1], [0, 1], {
    ease: [easeInOut],
  })
  const separation = useTransform(
    () => panelProgress.get() * viewportDiagonal.get() * 0.55,
  )
  const overlayOpacity = useTransform(progress, [0.72, 1], [1, 0], {
    ease: [easeInOut],
  })
  const logoOpacity = useTransform(progress, [0, 0.24], [1, 0], {
    ease: [easeInOut],
  })

  useEffect(() => {
    if (!playing) return
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
    if (preference.matches) {
      onExited()
      return
    }

    const page = pageRef.current
    const overlay = overlayRef.current
    if (!logoReady || !page || !overlay) return

    let active = true
    let frame = 0
    let animation: ReturnType<typeof animate> | undefined

    const skipMotion = () => {
      if (!preference.matches) return
      active = false
      animation?.stop()
      onExited()
    }
    preference.addEventListener("change", skipMotion)

    // The landing content is already mounted. Wait for the eager images and
    // fonts, then give the browser a frame to paint before moving the mask.
    const images = page.querySelectorAll<HTMLImageElement>(
      "img:not([loading='lazy'])",
    )
    void Promise.allSettled([
      document.fonts.ready,
      ...Array.from(images, (image) => image.decode()),
    ]).then(() => {
      if (!active) return
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (!active) return
          viewportDiagonal.set(
            Math.hypot(overlay.clientWidth, overlay.clientHeight),
          )
          animation = animate(progress, 1, {
            duration: 0.74,
            ease: "linear",
            onComplete: onExited,
          })
        })
      })
    })

    return () => {
      active = false
      cancelAnimationFrame(frame)
      animation?.stop()
      preference.removeEventListener("change", skipMotion)
    }
  }, [logoReady, onExited, pageRef, playing, progress, viewportDiagonal])

  return (
    <div
      ref={overlayRef}
      role="status"
      aria-live="polite"
      aria-label="Loading EXP Digital Solutions"
      className="fixed inset-0 z-[100] touch-none overflow-hidden overscroll-none motion-reduce:hidden"
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <defs>
          <mask id={maskId} x="0" y="0" width="100%" height="100%">
            <motion.rect
              width="100%"
              height="100%"
              fill="white"
              style={{ opacity: intactCover }}
            />
            <svg
              x="50%"
              y="50%"
              width={expWordmark.width}
              height={expWordmark.height}
              viewBox={expWordmark.viewBox}
              className="overflow-visible"
              style={{
                width: `min(${expWordmark.width}px, 80vw)`,
                transform: `translate(calc(${expWordmark.offsetX}px - min(${expWordmark.width / 2}px, 40vw)), -${expWordmark.height / 2}px)`,
              }}
            >
              {/* Start both diagonals at the wordmark's X intersection. */}
              <g data-x-reveal transform="translate(87.9 28)">
                {panels.map((panel) => (
                  <RevealPanel
                    key={panel.side}
                    panel={panel}
                    viewportDiagonal={viewportDiagonal}
                    separation={separation}
                  />
                ))}
                {[-cutAngle, cutAngle].map((angle) => (
                  <g key={angle} transform={`rotate(${angle})`}>
                    <motion.line
                      x1="-24"
                      x2="24"
                      stroke="black"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      style={{ scaleX: lineScale, strokeWidth }}
                    />
                  </g>
                ))}
              </g>
            </svg>
          </mask>
        </defs>
      </svg>
      <motion.div
        data-x-overlay
        className="absolute inset-0 bg-white"
        style={{ maskImage: `url(#${maskId})`, opacity: overlayOpacity }}
      />
      <div className="absolute inset-0 grid place-items-center">
        <motion.div style={{ opacity: logoOpacity }}>
          <ConverynLogoReveal onComplete={finishLogo} />
        </motion.div>
      </div>
    </div>
  )
}
