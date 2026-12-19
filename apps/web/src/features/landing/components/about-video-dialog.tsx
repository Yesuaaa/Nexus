"use client"

import type { ReactNode } from "react"
import { X } from "lucide-react"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { AboutVideo } from "../model/about-videos"
import { publicPaletteClass } from "./landing-layout"

export function AboutVideoDialog({
  video,
  className,
  children,
}: {
  video: AboutVideo
  className: string
  children: ReactNode
}) {
  return (
    <Dialog>
      <DialogTrigger
        type="button"
        className={cn("cursor-pointer text-left", className)}
      >
        {children}
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        overlayClassName="z-[70] bg-[#101c3a]/60 backdrop-blur-[6px]"
        className={cn(
          publicPaletteClass,
          "z-[71] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[min(980px,max(18rem,calc(100dvh-9rem)))] gap-0 overflow-auto rounded-[1.25rem] border-0 bg-[#f1f6f8] p-0 text-(color:--landing-ink) sm:rounded-[1.25rem] motion-reduce:animate-none",
        )}
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-5">
          <DialogTitle className="text-lg leading-tight font-semibold tracking-tight sm:text-[1.625rem]">
            {video.title}
          </DialogTitle>
          <DialogClose
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-(--landing-line) bg-white hover:bg-(--landing-line) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--landing-action)"
            aria-label="Close video"
          >
            <X size={20} aria-hidden="true" />
          </DialogClose>
        </div>
        <iframe
          title={`${video.title} video player`}
          src={`${video.embedUrl}?autoplay=1&rel=0&playsinline=1`}
          className="block aspect-video min-h-[200px] w-full bg-black"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
        <div className="flex items-center px-4 py-4 sm:px-6 sm:py-5">
          <a
            href={video.watchUrl}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-(color:--landing-action) underline underline-offset-[6px] hover:text-(color:--landing-action-hover) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--landing-action)"
          >
            Watch on YouTube
          </a>
        </div>
      </DialogContent>
    </Dialog>
  )
}
