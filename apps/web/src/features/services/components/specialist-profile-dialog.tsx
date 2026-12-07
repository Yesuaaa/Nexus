"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  FileImage,
  LoaderCircle,
  X,
} from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { buttonTones } from "@/components/ui/button-variants"
import { DetailDialogContent } from "@/components/ui/detail-dialog"
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { useAnimatedPanelClose } from "@/components/ui/use-animated-panel-close"
import { getInitials } from "@/lib/initials"
import { useAsyncResource } from "@/lib/use-async-resource"
import { useRestoreFocus } from "@/lib/use-restore-focus"
import { cn } from "@/lib/utils"
import {
  getServiceSpecialistProfile,
  type ServiceSpecialist,
  type ServiceSpecialistProfile,
  type SpecialistPortfolioProject,
} from "../api/services-api"

function safeHttpsUrl(value: string | null) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === "https:" && !url.username && !url.password
      ? url.toString()
      : null
  } catch {
    return null
  }
}

function ProjectThumbnail({
  project,
  detail = false,
}: {
  project: SpecialistPortfolioProject
  detail?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const imageUrl = safeHttpsUrl(project.thumbnailUrl)

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-lg bg-[var(--portal-elevated,#edf2f8)]",
        detail ? "h-[clamp(180px,40vh,420px)]" : "aspect-[16/10]",
      )}
    >
      {imageUrl && !failed ? (
        <img
          src={imageUrl}
          alt={project.title}
          loading={detail ? "eager" : "lazy"}
          className={cn(
            "absolute inset-0 size-full",
            detail ? "object-contain" : "object-cover",
          )}
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="grid size-full place-items-center text-[color:var(--portal-muted-foreground,#8191aa)]"
          aria-hidden="true"
        >
          <FileImage size={28} strokeWidth={1.5} />
        </div>
      )}
    </div>
  )
}

export function SpecialistProfileDialog({
  serviceId,
  specialist,
  selected,
  disabled = false,
  allowSelection = true,
  onChoose,
  onClose,
}: {
  serviceId: string
  specialist: ServiceSpecialist
  selected: boolean
  disabled?: boolean
  allowSelection?: boolean
  onChoose: (specialist: ServiceSpecialist) => void
  onClose: () => void
}) {
  const { open, handleOpenChange, closeAfterTransition } =
    useAnimatedPanelClose(onClose)
  const {
    data: profile,
    loading,
    error,
    retry,
  } = useAsyncResource<ServiceSpecialistProfile>(
    (signal) => getServiceSpecialistProfile(serviceId, specialist.id, signal),
    [serviceId, specialist.id],
  )
  const [activeProject, setActiveProject] =
    useState<SpecialistPortfolioProject | null>(null)
  const projectHeadingRef = useRef<HTMLHeadingElement>(null)
  const projectTriggersRef = useRef(new Map<string, HTMLButtonElement>())
  const lastProjectIdRef = useRef<string | null>(null)
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null)
  const restoreFocus = useRestoreFocus()
  const imageUrl = safeHttpsUrl(profile?.imageUrl ?? null)
  const avatarFailed = imageUrl !== null && imageUrl === failedAvatarUrl
  const bannerUrl = safeHttpsUrl(profile?.bannerUrl ?? null)
  const socialLinks =
    profile?.socialLinks?.flatMap((link) => {
      const url = safeHttpsUrl(link.url)
      return url ? [{ ...link, url }] : []
    }) ?? []
  const departmentName =
    profile?.department?.name || specialist.department?.name
  const displayName = profile?.fullName || specialist.fullName

  useEffect(() => {
    if (activeProject) {
      projectHeadingRef.current?.focus()
      return
    }
    if (lastProjectIdRef.current) {
      projectTriggersRef.current.get(lastProjectIdRef.current)?.focus()
      lastProjectIdRef.current = null
    }
  }, [activeProject])

  function showProject(project: SpecialistPortfolioProject) {
    lastProjectIdRef.current = project.id
    setActiveProject(project)
  }

  function chooseSpecialist() {
    if (!profile || disabled) return
    closeAfterTransition(() => onChoose(specialist))
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DetailDialogContent
        open={open}
        overlayClassName="z-[110] bg-[rgb(13_28_57_/_58%)]"
        className="z-[110] flex max-h-[calc(100dvh-32px)] w-[min(1000px,calc(100vw-32px))] max-w-[1000px] flex-col gap-0 overflow-hidden rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-0 text-[color:var(--portal-foreground,#17243a)] shadow-[0_24px_80px_rgb(7_20_48_/_28%)] max-[560px]:max-h-[calc(100dvh-20px)] max-[560px]:w-[calc(100vw-20px)]"
        onCloseAutoFocus={restoreFocus.onCloseAutoFocus}
      >
        <header className="relative flex h-36 shrink-0 items-end gap-4 bg-[var(--portal-brand,#203f80)] px-6 py-4 text-white sm:h-44 max-[560px]:px-4">
          {bannerUrl && (
            <div
              className="absolute inset-0 overflow-hidden rounded-t-2xl"
              aria-hidden="true"
            >
              <Image
                src={bannerUrl}
                alt=""
                fill
                unoptimized
                className="object-cover"
              />
              <div className="absolute inset-0 bg-black/30" />
            </div>
          )}
          <div className="relative -mb-14 grid size-[100px] shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-[var(--portal-selected,#eaf0fa)] text-2xl font-bold text-[color:var(--portal-selected-text,#294c96)] shadow-sm">
            {imageUrl && !avatarFailed ? (
              <Image
                src={imageUrl}
                alt=""
                fill
                sizes="92px"
                unoptimized
                className="size-full object-cover"
                onError={() => setFailedAvatarUrl(imageUrl)}
              />
            ) : (
              getInitials(displayName)
            )}
          </div>
          <div className="relative min-w-0 flex-1 self-start pt-1">
            <p className="m-0 text-[11px] font-bold tracking-[0.14em] text-white/75 uppercase">
              Specialist profile
            </p>
          </div>
          <button
            type="button"
            onClick={() => closeAfterTransition()}
            aria-label="Close specialist profile"
            className={cn(
              "relative grid size-11 shrink-0 cursor-pointer place-items-center self-start rounded-full border border-white/35 bg-[#17243a]/50 text-white hover:bg-[#17243a]/75",
              focusRing,
            )}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <DialogTitle className="sr-only">Specialist profile</DialogTitle>
        <DialogDescription className="sr-only">
          {allowSelection
            ? "Review this specialist’s background and featured projects before setting a preference."
            : "Review this specialist’s background, specialties, social links, and featured projects."}
        </DialogDescription>

        <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-6 pt-16 max-[560px]:px-5">
          {activeProject ? (
            <section aria-labelledby="specialist-project-detail-title">
              <button
                type="button"
                onClick={() => setActiveProject(null)}
                className={cn(
                  "mb-5 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[color:var(--portal-selected-text,#294c96)] hover:bg-[var(--portal-selected,#eef3ff)]",
                  focusRing,
                )}
              >
                <ArrowLeft size={17} aria-hidden="true" /> Back to profile
              </button>
              <ProjectThumbnail project={activeProject} detail />
              <h2
                ref={projectHeadingRef}
                id="specialist-project-detail-title"
                tabIndex={-1}
                className="mt-5 mb-0 text-2xl font-bold tracking-[-0.03em] text-[color:var(--portal-foreground,#17243a)] [overflow-wrap:anywhere]"
              >
                {activeProject.title}
              </h2>
              <p className="mt-3 mb-0 whitespace-pre-wrap text-sm leading-6 text-[color:var(--portal-secondary-text,#40516b)] [overflow-wrap:anywhere]">
                {activeProject.summary || "No project summary provided."}
              </p>
              {activeProject.contribution && (
                <div className="mt-5 rounded-xl bg-[var(--portal-elevated,#f5f8fd)] p-4">
                  <h3 className="m-0 text-xs font-bold tracking-[0.12em] text-[color:var(--portal-muted-foreground,#526584)] uppercase">
                    Contribution
                  </h3>
                  <p className="mt-2 mb-0 whitespace-pre-wrap text-sm leading-6 text-[color:var(--portal-secondary-text,#40516b)] [overflow-wrap:anywhere]">
                    {activeProject.contribution}
                  </p>
                </div>
              )}
              {safeHttpsUrl(activeProject.projectUrl) && (
                <a
                  href={safeHttpsUrl(activeProject.projectUrl) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View project: ${activeProject.title}`}
                  className={cn(
                    "mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg border border-[color:var(--portal-border,#dce3ee)] px-4 text-sm font-semibold text-[color:var(--portal-selected-text,#294c96)] hover:bg-[var(--portal-hover,#f5f8fd)]",
                    focusRing,
                  )}
                >
                  View project <ArrowUpRight size={16} aria-hidden="true" />
                </a>
              )}
            </section>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="m-0 text-[clamp(24px,4vw,32px)] leading-tight font-bold tracking-[-0.04em] text-[color:var(--portal-foreground,#17243a)] [overflow-wrap:anywhere]">
                    {displayName}
                  </h2>
                  <p className="mt-1 mb-0 text-sm font-semibold text-[color:var(--portal-secondary-text,#40516b)]">
                    {profile?.position || specialist.position || "Specialist"}
                  </p>
                  {departmentName && (
                    <p className="mt-2 mb-0 inline-flex rounded-full bg-[var(--portal-selected,#eaf0fa)] px-3 py-1 text-xs font-semibold text-[color:var(--portal-selected-text,#294c96)]">
                      {departmentName}
                    </p>
                  )}
                  {socialLinks.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-xs font-semibold text-[color:var(--portal-muted-foreground,#687e9e)]">
                        Socials:
                      </span>
                      {socialLinks.map((link) => (
                        <a
                          key={`${link.platform}-${link.url}`}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${link.platform} profile for ${displayName}`}
                          className={cn(
                            "inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-semibold text-[color:var(--portal-selected-text,#294c96)] underline-offset-4 hover:underline",
                            focusRing,
                          )}
                        >
                          {link.platform.toLowerCase() === "linkedin" && (
                            <span
                              className="inline-grid size-4 place-items-center rounded-[3px] bg-[var(--portal-brand,#294c96)] text-[10px] leading-none font-extrabold text-white"
                              aria-hidden="true"
                            >
                              in
                            </span>
                          )}
                          {link.platform} profile
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {loading ? (
                <div className="grid min-h-48 place-items-center" role="status">
                  <span className="inline-flex items-center gap-3 text-sm font-medium text-[color:var(--portal-muted-foreground,#526584)]">
                    <LoaderCircle
                      className="animate-spin motion-reduce:animate-none"
                      size={19}
                      aria-hidden="true"
                    />
                    Loading profile…
                  </span>
                </div>
              ) : error ? (
                <div
                  className="mt-8 rounded-xl border border-[color:var(--portal-danger-border,#efd1d9)] bg-[var(--portal-danger-hover,#fff8f9)] p-5"
                  role="alert"
                >
                  <p className="m-0 text-sm leading-6 text-[color:var(--portal-danger,#87223d)]">
                    We couldn’t load this profile. Try again to review their
                    background and projects.
                  </p>
                  <button
                    type="button"
                    onClick={retry}
                    className={cn(
                      "mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] px-4 text-sm font-semibold text-[color:var(--portal-selected-text,#294c96)] hover:bg-[var(--portal-hover,#f5f8fd)]",
                      focusRing,
                    )}
                  >
                    Retry profile
                  </button>
                </div>
              ) : profile ? (
                <>
                  <section
                    className="mt-7"
                    aria-labelledby="specialist-about-title"
                  >
                    <h2
                      id="specialist-about-title"
                      className="m-0 text-xs font-bold tracking-[0.14em] text-[color:var(--portal-muted-foreground,#687e9e)] uppercase"
                    >
                      About
                    </h2>
                    <p className="mt-2 mb-0 whitespace-pre-wrap text-sm leading-6 text-[color:var(--portal-secondary-text,#40516b)] [overflow-wrap:anywhere]">
                      {profile.bio?.trim() ||
                        "No biography has been added yet."}
                    </p>
                  </section>

                  <section
                    className="mt-7"
                    aria-labelledby="specialist-specialties-title"
                  >
                    <h2
                      id="specialist-specialties-title"
                      className="m-0 text-xs font-bold tracking-[0.14em] text-[color:var(--portal-muted-foreground,#687e9e)] uppercase"
                    >
                      Specialties
                    </h2>
                    {profile.specialties.length ? (
                      <ul className="mt-3 mb-0 flex list-none flex-wrap gap-2 p-0">
                        {profile.specialties.map((specialty, index) => (
                          <li
                            key={`${specialty}-${index}`}
                            className="rounded-full border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,#f8faff)] px-3 py-1.5 text-sm font-medium text-[color:var(--portal-selected-text,#344b70)]"
                          >
                            {specialty}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 mb-0 text-sm leading-6 text-[color:var(--portal-muted-foreground,#687e9e)]">
                        No specialties listed.
                      </p>
                    )}
                  </section>

                  <section
                    className="mt-8"
                    aria-labelledby="specialist-featured-title"
                  >
                    <h2
                      id="specialist-featured-title"
                      className="m-0 text-base font-bold tracking-[-0.02em] text-[color:var(--portal-foreground,#17243a)]"
                    >
                      Featured projects
                    </h2>
                    {profile.projects.length ? (
                      <div className="mt-3 grid grid-cols-1 gap-3 min-[640px]:grid-cols-2 min-[900px]:grid-cols-3">
                        {profile.projects.map((project) => (
                          <article
                            key={project.id}
                            className="min-w-0 overflow-hidden rounded-xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-1.5"
                          >
                            <ProjectThumbnail project={project} />
                            <h3 className="mt-2 mb-0 line-clamp-2 px-1.5 text-sm leading-5 font-bold text-[color:var(--portal-selected-text,#243c69)] [overflow-wrap:anywhere]">
                              {project.title}
                            </h3>
                            <p className="mt-0.5 mb-0 line-clamp-2 px-1.5 text-xs leading-5 text-[color:var(--portal-muted-foreground,#687e9e)] [overflow-wrap:anywhere]">
                              {project.summary ||
                                "Project details available in the full view."}
                            </p>
                            <button
                              type="button"
                              ref={(node) => {
                                if (node)
                                  projectTriggersRef.current.set(
                                    project.id,
                                    node,
                                  )
                              }}
                              onClick={() => showProject(project)}
                              aria-label={`View project: ${project.title}`}
                              className={cn(
                                "mt-2 inline-flex min-h-11 w-full cursor-pointer items-center justify-start gap-1.5 border-t border-[color:var(--portal-border,#e6eaf0)] px-1.5 pt-1 text-sm font-semibold text-[color:var(--portal-selected-text,#294c96)] hover:underline",
                                focusRing,
                              )}
                            >
                              View project{" "}
                              <ArrowRight size={15} aria-hidden="true" />
                            </button>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 mb-0 rounded-xl bg-[var(--portal-elevated,#f5f8fd)] p-4 text-sm leading-6 text-[color:var(--portal-muted-foreground,#687e9e)]">
                        No featured projects have been added yet.
                      </p>
                    )}
                  </section>
                </>
              ) : null}
            </>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[color:var(--portal-border,#e6eaf0)] bg-[var(--portal-elevated,white)] px-6 py-4 max-[560px]:px-4">
          <p className="m-0 max-w-[390px] text-xs leading-5 text-[color:var(--portal-muted-foreground,#687e9e)]">
            {allowSelection
              ? "Availability and project fit are reviewed by the department before a specialist is confirmed."
              : "View the specialist’s background and featured work from your request conversation."}
          </p>
          <div className="ml-auto flex flex-wrap gap-2 max-[560px]:w-full max-[560px]:flex-col-reverse">
            <button
              type="button"
              onClick={() => closeAfterTransition()}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] px-4 text-sm font-semibold text-[color:var(--portal-selected-text,#294c96)] hover:bg-[var(--portal-hover,#f5f8fd)]",
                focusRing,
              )}
            >
              Close profile
            </button>
            {allowSelection && !activeProject && (
              <button
                type="button"
                disabled={
                  !profile || loading || Boolean(error) || disabled || selected
                }
                onClick={chooseSpecialist}
                className={cn(
                  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border-0 px-5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 max-[560px]:w-full",
                  buttonTones.brand,
                  focusRing,
                )}
              >
                {selected
                  ? "Selected as preferred specialist"
                  : `Choose ${displayName.trim().split(/\s+/)[0]} as preferred specialist`}
              </button>
            )}
          </div>
        </footer>
      </DetailDialogContent>
    </Dialog>
  )
}
