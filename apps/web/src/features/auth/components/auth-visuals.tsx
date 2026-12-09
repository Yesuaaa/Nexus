import { MessageSquareText } from "lucide-react"
import { useEffect, useId, useState } from "react"
import { cn } from "@/lib/utils"
import type { AuthCopy } from "../content/auth-copy"
import type { AuthLanguage } from "../model/types"

const workflow = {
  en: {
    label: "Client workflow",
    steps: [
      {
        word: "Discuss.",
        title: "All project discussions",
        accent: "in one focused thread.",
        description:
          "Keep requirements, feedback, and service requests organized directly inside chat.",
      },
      {
        word: "Quote.",
        title: "Instant quotations",
        accent: "built inside your chat.",
        description:
          "Review itemized pricing, scope breakdowns, and timelines without leaving the conversation.",
      },
      {
        word: "Approve.",
        title: "Real-time updates",
        accent: "and clear accountability.",
        description:
          "Track active deliverables, assigned squad members, and milestone logs in real time.",
      },
    ],
  },
  fil: {
    label: "Proseso ng kliyente",
    steps: [
      {
        word: "Talakayin.",
        title: "Lahat ng usapan sa proyekto",
        accent: "sa iisang thread.",
        description:
          "Panatilihing organisado ang mga kinakailangan, feedback, at kahilingan sa chat.",
      },
      {
        word: "Presyo.",
        title: "Mabilis na quotation",
        accent: "sa loob ng iyong chat.",
        description:
          "Suriin ang presyo, saklaw, at timeline nang hindi umaalis sa usapan.",
      },
      {
        word: "Aprubahan.",
        title: "Mga real-time na update",
        accent: "at malinaw na pananagutan.",
        description:
          "Subaybayan ang mga deliverable, miyembro ng team, at milestone sa real time.",
      },
    ],
  },
} as const

export function ClientWorkflowPanel({
  copy,
  language,
}: {
  copy: AuthCopy
  language: AuthLanguage
}) {
  const [active, setActive] = useState(0)
  const [interacted, setInteracted] = useState(false)
  const detailsId = useId()
  const { label, steps } = workflow[language]
  const step = steps[active]

  useEffect(() => {
    if (interacted) return
    const desktop = window.matchMedia("(min-width: 850px)")
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    let timer: ReturnType<typeof setInterval> | undefined

    function update() {
      clearInterval(timer)
      if (!desktop.matches || reduced.matches) return
      timer = setInterval(() => {
        if (document.visibilityState === "visible") {
          setActive((index) => (index + 1) % steps.length)
        }
      }, 6000)
    }

    update()
    desktop.addEventListener("change", update)
    reduced.addEventListener("change", update)
    return () => {
      clearInterval(timer)
      desktop.removeEventListener("change", update)
      reduced.removeEventListener("change", update)
    }
  }, [interacted, steps.length])

  return (
    <aside
      className="m-3 flex min-w-0 flex-col rounded-[24px] bg-[#29498e] px-[clamp(20px,2vw,36px)] py-[clamp(28px,2.6vw,48px)] text-white max-[850px]:hidden lg:m-4"
      aria-label={copy.community}
      onPointerEnter={() => setInteracted(true)}
      onFocus={() => setInteracted(true)}
    >
      <div className="flex items-center justify-between gap-4">
        <p className="text-[11px] font-bold tracking-[0.14em] uppercase">
          {label}
        </p>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/20 bg-white/5 text-[#e6edff]">
          <MessageSquareText aria-hidden="true" size={17} />
        </span>
      </div>

      <div className="flex flex-1 items-center py-10">
        <div className="w-full space-y-px" role="group" aria-label={label}>
          {steps.map((item, index) => {
            const selected = active === index
            return (
              <button
                key={item.word}
                type="button"
                aria-current={selected ? "step" : undefined}
                aria-controls={detailsId}
                onClick={() => {
                  setInteracted(true)
                  setActive(index)
                }}
                className={cn(
                  "relative flex min-h-[clamp(60px,5.75vw,88px)] w-full cursor-pointer items-center gap-[clamp(10px,1.3vw,21px)] px-[clamp(14px,1.6vw,24px)] py-2.5 text-left first:rounded-t-2xl last:rounded-b-2xl focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#8cc3ff] motion-safe:transition-colors",
                  selected
                    ? "bg-white text-[#203f8c]"
                    : "bg-white/10 text-white hover:bg-white/20",
                )}
              >
                <span
                  aria-hidden="true"
                  className="text-[11px] font-bold tabular-nums"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 text-[clamp(28px,3.15vw,54px)] leading-none font-bold tracking-[-0.055em] [overflow-wrap:anywhere]">
                  {item.word}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div id={detailsId} className="min-h-28">
        <h2 className="text-[clamp(19px,1.6vw,27px)] leading-tight font-bold tracking-[-0.035em]">
          {step.title}
          <span className="block text-[#d6e2ff]">{step.accent}</span>
        </h2>
        <p className="mt-3 max-w-[42ch] text-sm leading-snug text-[#e6edff]">
          {step.description}
        </p>
      </div>
    </aside>
  )
}
