"use client"

import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type Ref,
} from "react"
import { cn } from "@/lib/utils"
import styles from "./converyn-logo-reveal.module.css"

// Draw each mask through the middle of its filled silhouette.
const xSegments = [
  {
    silhouette: "M58.5 3.3 H69 L81 18 L76 23.8 Z",
    line: "M61 1.5 L79 25.5",
    strokeWidth: 14,
  },
  {
    silhouette: "M108 3.3 H118 L100.8 23.8 L95.8 18 Z",
    line: "M116 1.5 L98 25.5",
    strokeWidth: 14,
  },
  {
    silhouette: "M57.8 60.4 L87.9 26.7 L118 60.4 H113 L87.9 30.5 L62.8 60.4 Z",
    line: "M60.3 60.4 L87.9 28.6 L115.5 60.4",
    strokeWidth: 8,
  },
  {
    silhouette:
      "M64.2 60.4 L87.9 31.8 L111.6 60.4 H107 L87.9 38.3 L68.8 60.4 Z",
    line: "M66.5 60.4 L87.9 35.1 L109.3 60.4",
    strokeWidth: 8,
  },
]

export const expWordmark = {
  viewBox: "0 0 176 64",
  width: 198,
  height: 72,
  offsetX: 6,
}

export type ConverynLogoRevealHandle = { replay: () => void }

export function ConverynLogoReveal({
  ref,
  onComplete,
  variant = "wordmark",
}: {
  ref?: Ref<ConverynLogoRevealHandle>
  onComplete?: () => void
  variant?: "wordmark" | "x"
}) {
  const logoRef = useRef<SVGSVGElement>(null)
  const lastStrokeRef = useRef<SVGPathElement>(null)
  const id = useId()
  const isX = variant === "x"
  const solidFill = isX ? "light-dark(#262626, #f2f1ee)" : "#262626"

  useImperativeHandle(
    ref,
    () => ({
      replay() {
        for (const animation of logoRef.current?.getAnimations({
          subtree: true,
        }) ?? []) {
          animation.currentTime = 0
          animation.play()
        }
      },
    }),
    [],
  )

  useLayoutEffect(() => {
    if (!onComplete || isX) return
    let active = true
    const animation = lastStrokeRef.current?.getAnimations()[0]
    const finish = () => {
      if (active) onComplete()
    }
    void Promise.resolve(animation?.finished).then(finish, finish)
    return () => {
      active = false
    }
  }, [isX, onComplete])

  return (
    <svg
      ref={logoRef}
      data-logo-fill
      viewBox={isX ? "55 0 66 64" : expWordmark.viewBox}
      preserveAspectRatio="xMidYMid meet"
      role={isX ? undefined : "img"}
      aria-label={isX ? undefined : "EXP"}
      aria-hidden={isX || undefined}
      className={cn(
        "block max-w-[80vw]",
        styles.logo,
        isX ? [styles.symbol, "h-10 w-auto"] : "relative overflow-visible",
      )}
      style={
        isX
          ? undefined
          : {
              left: expWordmark.offsetX,
              width: expWordmark.width,
              height: expWordmark.height,
            }
      }
    >
      <defs>
        <linearGradient
          id={`${id}-accent`}
          gradientUnits="userSpaceOnUse"
          x1="87.9"
          y1="26.7"
          x2="87.9"
          y2="60.4"
        >
          <stop
            offset="0%"
            stopColor={isX ? "light-dark(#32e2f5, #f2f1ee)" : "#32e2f5"}
          />
          <stop
            offset="48%"
            stopColor={isX ? "light-dark(#2c91b7, #f2f1ee)" : "#2c91b7"}
          />
          <stop
            offset="100%"
            stopColor={isX ? "light-dark(#34306e, #f2f1ee)" : "#34306e"}
          />
        </linearGradient>
      </defs>

      {/* The source mark uses three floating bars rather than a stemmed E. */}
      {!isX && (
        <g fill="none" stroke="#262626" strokeLinecap="butt" strokeWidth="7.4">
          <path data-draw pathLength={1} d="M4 7 H50" />
          <path
            data-draw
            pathLength={1}
            d="M4 32 H50"
            style={{ animationDelay: "45ms" }}
          />
          <path
            data-draw
            pathLength={1}
            d="M4 57 H50"
            style={{ animationDelay: "90ms" }}
          />
        </g>
      )}

      <defs>
        {xSegments.map(({ line, strokeWidth }, index) => (
          <mask
            key={line}
            id={`${id}-x-${index}`}
            maskUnits="userSpaceOnUse"
            x="55"
            y="0"
            width="66"
            height="64"
          >
            <path
              data-draw
              pathLength={1}
              style={{
                animationDelay: `${isX ? index * 30 : (index + 3) * 45}ms`,
              }}
              d={line}
              fill="none"
              stroke="white"
              strokeLinecap="square"
              strokeWidth={strokeWidth}
            />
          </mask>
        ))}
        {!isX && (
          <mask
            id={`${id}-p-reveal`}
            maskUnits="userSpaceOnUse"
            x="120"
            y="-1"
            width="58"
            height="67"
          >
            <path
              ref={lastStrokeRef}
              data-draw
              pathLength={1}
              style={{ animationDelay: "315ms" }}
              d="M130 7 H151.5 C161.5 7 167.8 14.2 167.8 23.5 C167.8 32.8 161.5 40 151.5 40 H130 V56.3"
              fill="none"
              stroke="white"
              strokeLinecap="square"
              strokeLinejoin="round"
              strokeWidth="12"
            />
          </mask>
        )}
      </defs>

      {isX && (
        <g
          data-exp-base=""
          className="motion-reduce:hidden"
          fill="light-dark(#929292, #545454)"
        >
          {xSegments.map(({ silhouette }) => (
            <path key={silhouette} d={silhouette} />
          ))}
        </g>
      )}
      <g data-exp-mark="">
        {xSegments.map(({ silhouette }, index) => (
          <path
            key={silhouette}
            d={silhouette}
            fill={index < 2 ? solidFill : `url(#${id}-accent)`}
            mask={`url(#${id}-x-${index})`}
            className={isX ? "motion-reduce:[mask:none]" : undefined}
          />
        ))}
      </g>

      {/* A single silhouette keeps the P rail, bowl, and square foot exact. */}
      {!isX && (
        <path
          d="M125.7 3.3 H151.7 C163.2 3.3 171.9 12.1 171.9 23.5 C171.9 34.9 163.2 43.8 151.7 43.8 H134.5 V60.4 H125.7 V36.2 H151.1 C158.6 36.2 163.6 30.8 163.6 23.5 C163.6 16.3 158.6 10.7 151.1 10.7 H125.7 Z"
          fill="#262626"
          mask={`url(#${id}-p-reveal)`}
        />
      )}
    </svg>
  )
}
