"use client"

import { Checkbox } from "@/components/ui/checkbox"

import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { formFieldClass } from "@/components/ui/form-control-styles"

import { Form } from "@/components/ui/form"

import { useId, useState, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { sileo } from "@/lib/toast"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { ProfileOverview } from "../components/profile-overview"
import { ProfileImagesEditor } from "../components/profile-images-editor"
import { ProfileImageUpload } from "../components/profile-image-upload"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { roleLabels } from "@/features/auth/model/roles"
import {
  getProfile,
  savePersonalProfile,
  saveProfileAbout,
  saveSpecialistProfile,
  type Profile,
  type SpecialistProfile,
  type PortfolioProject,
} from "../api/profile-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { PH_MOBILE_PATTERN, LETTERS_ONLY_NAME_PATTERN } from "@/lib/validation"

function Field({
  label,
  children,
  hint,
}: {
  label: string
  children: ReactNode
  hint?: string
}) {
  return (
    <label className={`${formFieldClass} content-start`}>
      {label}
      {children}
      {hint && (
        <span className="text-[11px] font-normal leading-5 text-[color:var(--portal-muted-foreground,#738096)]">
          {hint}
        </span>
      )}
    </label>
  )
}

function ReadOnlyField({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className={`${formFieldClass} content-start`}>
      <span>{label}</span>
      <div className="min-h-10 w-full min-w-0 cursor-default rounded-lg border border-[color:var(--portal-border,#d6dfec)] bg-[var(--portal-control-surface,#f5f7fa)] px-3 py-2 text-sm leading-5 font-normal text-foreground select-none [overflow-wrap:anywhere]">
        {value}
      </div>
      {hint && (
        <span className="text-[11px] font-normal leading-5 text-[color:var(--portal-muted-foreground,#738096)]">
          {hint}
        </span>
      )}
    </div>
  )
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section
      id={id}
      className="portal-content-card scroll-mt-6 rounded-xl border border-[color:var(--portal-border,#e1e6ee)] bg-background p-5 sm:p-6"
    >
      <header className="mb-6 pr-8">
        <h2 className="m-0 text-base font-semibold text-[color:var(--portal-foreground,#182235)]">
          {title}
        </h2>
        <p className="mt-2 mb-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#738096)]">
          {description}
        </p>
      </header>
      {children}
    </section>
  )
}
function ErrorMessage({ message }: { message: string }) {
  return message ? (
    <Alert variant="text" className="leading-5">
      {message}
    </Alert>
  ) : null
}

function validatePersonalField(input: HTMLInputElement) {
  if (input.name === "fullName") {
    const value = input.value.trim()
    input.setCustomValidity(
      value.length < 2
        ? "Enter at least 2 characters."
        : !LETTERS_ONLY_NAME_PATTERN.test(value)
          ? "Use letters and spaces only; numbers and symbols are not allowed."
          : "",
    )
  } else if (input.name === "contactNumber") {
    input.setCustomValidity(
      input.value && !PH_MOBILE_PATTERN.test(input.value)
        ? "Enter exactly 11 digits starting with 09 or 08."
        : "",
    )
  }
}

function PersonalDetails({
  profile,
  onSaved,
  contactOnly = false,
  onBusyChange,
}: {
  profile: Profile
  onSaved: (data: Profile) => void
  contactOnly?: boolean
  onBusyChange: (busy: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const editsName = !contactOnly || !profile.user.fullName?.trim()
  const [pending, setPending] = useState<{
    fullName: string
    contactNumber: string
  } | null>(null)
  function confirmSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const fullName = editsName
      ? String(data.get("fullName") || "").trim()
      : profile.user.fullName || ""
    setError("")
    setPending({
      fullName,
      contactNumber: String(data.get("contactNumber") || "").trim(),
    })
  }
  async function save() {
    if (!pending || busy) return
    setBusy(true)
    onBusyChange(true)
    setError("")
    try {
      onSaved(
        await savePersonalProfile(pending.fullName, pending.contactNumber),
      )
      window.dispatchEvent(new Event("nexus:account-updated"))
      sileo.success({
        title: contactOnly
          ? "Contact information updated"
          : "Personal details updated",
      })
    } catch (reason) {
      setError(
        errorMessage(reason, "Your changes could not be saved. Try again."),
      )
    } finally {
      setBusy(false)
      onBusyChange(false)
    }
  }
  return (
    <Section
      id="personal"
      title={contactOnly ? "Contact information" : "Personal details"}
      description={
        contactOnly
          ? "Keep your contact number up to date."
          : "Keep your name and contact information up to date."
      }
    >
      <Form
        onSubmitCapture={(event) => {
          for (const name of ["fullName", "contactNumber"]) {
            const input = event.currentTarget.elements.namedItem(name)
            if (input instanceof HTMLInputElement) validatePersonalField(input)
          }
        }}
        onSubmit={confirmSave}
        className="grid gap-5"
      >
        <fieldset
          disabled={busy}
          className="m-0 grid min-w-0 gap-5 border-0 p-0 sm:grid-cols-2"
        >
          {editsName && (
            <Field label="Full name">
              <FormInput
                name="fullName"
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
                onChange={(event) => validatePersonalField(event.currentTarget)}
                defaultValue={profile.user.fullName || ""}
              />
            </Field>
          )}
          <Field label="Contact number">
            <FormInput
              name="contactNumber"
              type="tel"
              autoComplete="tel"
              inputMode="numeric"
              minLength={11}
              maxLength={11}
              autoFocus={contactOnly}
              onChange={(event) => validatePersonalField(event.currentTarget)}
              defaultValue={profile.user.contactNumber || ""}
            />
          </Field>
          <ReadOnlyField
            label="Email address"
            value={profile.user.email}
            hint="Contact an administrator to change your email address or role"
          />
          <ReadOnlyField
            label="Account role"
            value={roleLabels[profile.user.role]}
          />
        </fieldset>
        <div className="flex justify-end border-t border-[color:var(--portal-border,#eceef1)] pt-4">
          <Button type="submit" variant="brand" size="touch" disabled={busy}>
            {busy
              ? "Saving…"
              : contactOnly
                ? "Save contact information"
                : "Save personal details"}
          </Button>
        </div>
      </Form>
      {pending && (
        <ConfirmationDialog
          title={
            contactOnly ? "Save contact information?" : "Save personal details?"
          }
          description="Confirm that you want to save these changes to your profile."
          confirmLabel="Save changes"
          pendingLabel="Saving…"
          cancelLabel="Back to editing"
          destructive={false}
          pending={busy}
          error={error}
          onClose={() => {
            if (!busy) {
              setPending(null)
              setError("")
            }
          }}
          onConfirm={() => void save()}
        />
      )}
    </Section>
  )
}

function AboutEditor({
  profile,
  onSaved,
  onBusyChange,
}: {
  profile: Profile
  onSaved: (data: Profile) => void
  onBusyChange: (busy: boolean) => void
}) {
  const [bio, setBio] = useState(profile.about ?? profile.specialist?.bio ?? "")
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function save() {
    if (busy) return
    setBusy(true)
    onBusyChange(true)
    setError("")
    try {
      onSaved(
        profile.specialist
          ? await saveSpecialistProfile({
              ...profile.specialist,
              bio: bio.trim(),
            })
          : await saveProfileAbout(bio.trim()),
      )
      sileo.success({ title: "About updated" })
    } catch (reason) {
      setError(
        errorMessage(reason, "Your changes could not be saved. Try again."),
      )
    } finally {
      setBusy(false)
      onBusyChange(false)
    }
  }
  return (
    <Section
      id="about"
      title="About"
      description="Introduce yourself, your experience, and how you help clients."
    >
      <Form
        onSubmit={(event) => {
          event.preventDefault()
          if (!busy) {
            setError("")
            setConfirming(true)
          }
        }}
        className="grid gap-5"
      >
        <Field label="About">
          <FormTextarea
            autoFocus
            rows={6}
            maxLength={2000}
            value={bio}
            disabled={busy}
            onChange={(event) => setBio(event.target.value)}
          />
        </Field>
        <div className="flex justify-end border-t border-[color:var(--portal-border,#eceef1)] pt-4">
          <Button type="submit" variant="brand" size="touch" disabled={busy}>
            Save about
          </Button>
        </div>
      </Form>
      {confirming && (
        <ConfirmationDialog
          title="Save about?"
          description="Confirm that you want to update the About section of your profile."
          confirmLabel="Save changes"
          pendingLabel="Saving…"
          cancelLabel="Back to editing"
          destructive={false}
          pending={busy}
          error={error}
          onClose={() => {
            if (!busy) {
              setConfirming(false)
              setError("")
            }
          }}
          onConfirm={() => void save()}
        />
      )}
    </Section>
  )
}

function SpecialistEditor({
  specialist,
  onSaved,
  onUploadingChange,
}: {
  specialist: SpecialistProfile
  onSaved: (data: Profile) => void
  onUploadingChange: (busy: boolean) => void
}) {
  const [draft, setDraft] = useState(specialist)
  const [original, setOriginal] = useState(specialist)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [specialties, setSpecialties] = useState(
    specialist.specialties.join(", "),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const id = useId()
  function project(index: number, patch: Partial<PortfolioProject>) {
    setDraft((value) => ({
      ...value,
      projects: value.projects.map((item, at) =>
        at === index ? { ...item, ...patch } : item,
      ),
    }))
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (uploadingImage) return
    setBusy(true)
    setError("")
    try {
      const data = await saveSpecialistProfile({
        ...draft,
        updatedAt:
          JSON.stringify({ ...specialist, updatedAt: "" }) ===
          JSON.stringify({ ...original, updatedAt: "" })
            ? specialist.updatedAt
            : original.updatedAt,
        specialties: specialties
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      })
      onSaved(data)
      if (data.specialist) {
        setDraft(data.specialist)
        setOriginal(data.specialist)
      }
      sileo.success({ title: "Specialist profile updated" })
    } catch (reason) {
      setError(
        errorMessage(reason, "Your changes could not be saved. Try again."),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section
      id="specialist"
      title="Specialist profile"
      description="Introduce yourself to clients. Published projects, specialties, and social links appear on your specialist profile."
    >
      <Form onSubmit={save} className="grid gap-6">
        <fieldset
          disabled={busy || uploadingImage}
          className="m-0 grid min-w-0 gap-6 border-0 p-0"
        >
          <Field label="About">
            <FormTextarea
              rows={4}
              maxLength={2000}
              value={draft.bio}
              onChange={(event) =>
                setDraft({ ...draft, bio: event.target.value })
              }
            />
          </Field>
          <Field
            label="Specialties"
            hint="Separate specialties with commas. Up to 20 specialties, 80 characters each."
          >
            <FormTextarea
              rows={2}
              value={specialties}
              onChange={(event) => setSpecialties(event.target.value)}
              placeholder="Web development, UI design, Project management"
            />
          </Field>
          <div className="grid gap-4 border-t border-[color:var(--portal-border,#eceef1)] pt-6">
            <div>
              <h3 className="m-0 text-sm font-semibold">Social links</h3>
              <p className="mt-1 mb-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#738096)]">
                Add LinkedIn, your website, or other professional accounts.
              </p>
            </div>
            {draft.socialLinks.map((link, index) => (
              <div
                key={`${id}-social-${index}`}
                className="grid gap-3 rounded-lg border border-[color:var(--portal-border,#e1e6ee)] p-4 sm:grid-cols-[1fr_2fr_auto]"
              >
                <Field label="Platform">
                  <FormInput
                    required
                    maxLength={40}
                    value={link.platform}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        socialLinks: draft.socialLinks.map((item, at) =>
                          at === index
                            ? { ...item, platform: event.target.value }
                            : item,
                        ),
                      })
                    }
                    placeholder="LinkedIn"
                  />
                </Field>
                <Field label="URL">
                  <FormInput
                    type="url"
                    required
                    maxLength={2048}
                    value={link.url}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        socialLinks: draft.socialLinks.map((item, at) =>
                          at === index
                            ? { ...item, url: event.target.value }
                            : item,
                        ),
                      })
                    }
                    placeholder="https://…"
                  />
                </Field>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 self-end text-[color:var(--portal-danger,#bc3649)]"
                  aria-label={`Remove social link ${index + 1}`}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      socialLinks: draft.socialLinks.filter(
                        (_, at) => at !== index,
                      ),
                    })
                  }
                >
                  <Trash2 size={16} aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="min-h-11 justify-self-start text-xs"
              disabled={draft.socialLinks.length >= 10}
              onClick={() =>
                setDraft({
                  ...draft,
                  socialLinks: [
                    ...draft.socialLinks,
                    { platform: "", url: "" },
                  ],
                })
              }
            >
              <Plus size={15} aria-hidden="true" />
              Add social link
            </Button>
          </div>
          <div className="grid gap-4 border-t border-[color:var(--portal-border,#eceef1)] pt-6">
            <div>
              <h3 className="m-0 text-sm font-semibold">Featured projects</h3>
              <p className="mt-1 mb-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#738096)]">
                Show your best work. Only projects marked Published are visible
                to clients.
              </p>
            </div>
            {draft.projects.map((item, index) => (
              <section
                key={`${id}-project-${index}`}
                className="portal-content-card grid gap-4 rounded-xl border border-[color:var(--portal-border,#e1e6ee)] p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h4 className="m-0 text-sm font-medium">
                    Project {index + 1}
                  </h4>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 text-[color:var(--portal-danger,#bc3649)]"
                    aria-label={`Remove project ${index + 1}`}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        projects: draft.projects.filter(
                          (_, at) => at !== index,
                        ),
                      })
                    }
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </Button>
                </div>
                <Field label="Project title">
                  <FormInput
                    required
                    maxLength={160}
                    value={item.title}
                    onChange={(event) =>
                      project(index, { title: event.target.value })
                    }
                  />
                </Field>
                <Field label="Summary">
                  <FormTextarea
                    required
                    rows={3}
                    maxLength={3000}
                    value={item.summary}
                    onChange={(event) =>
                      project(index, { summary: event.target.value })
                    }
                  />
                </Field>
                <Field label="Your contribution">
                  <FormTextarea
                    rows={2}
                    maxLength={2000}
                    value={item.contribution}
                    onChange={(event) =>
                      project(index, { contribution: event.target.value })
                    }
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <ProfileImageUpload
                      kind="project"
                      value={item.thumbnailUrl}
                      label={`Project ${index + 1} image`}
                      onUploaded={(url) =>
                        project(index, { thumbnailUrl: url })
                      }
                      onUploadingChange={(value) => {
                        setUploadingImage(value)
                        onUploadingChange(value)
                      }}
                    />
                  </div>
                  <Field label="Project image URL">
                    <FormInput
                      type="url"
                      maxLength={2048}
                      value={item.thumbnailUrl}
                      onChange={(event) =>
                        project(index, { thumbnailUrl: event.target.value })
                      }
                      placeholder="https://…"
                    />
                  </Field>
                  <Field label="Project link">
                    <FormInput
                      type="url"
                      maxLength={2048}
                      value={item.projectUrl}
                      onChange={(event) =>
                        project(index, { projectUrl: event.target.value })
                      }
                      placeholder="https://…"
                    />
                  </Field>
                </div>
                <label className="flex min-h-11 items-center gap-3 text-xs">
                  <Checkbox
                    checked={item.isPublished}
                    onChange={(event) =>
                      project(index, { isPublished: event.target.checked })
                    }
                  />
                  Published · visible to clients
                </label>
              </section>
            ))}
            <Button
              type="button"
              variant="outline"
              className="min-h-11 justify-self-start text-xs"
              disabled={draft.projects.length >= 12}
              onClick={() =>
                setDraft({
                  ...draft,
                  projects: [
                    ...draft.projects,
                    {
                      title: "",
                      summary: "",
                      contribution: "",
                      thumbnailUrl: "",
                      projectUrl: "",
                      isPublished: false,
                    },
                  ],
                })
              }
            >
              <Plus size={15} aria-hidden="true" />
              Add featured project
            </Button>
          </div>
        </fieldset>
        <ErrorMessage message={error} />
        <div className="flex justify-end border-t border-[color:var(--portal-border,#eceef1)] pt-4">
          <Button
            variant="brand"
            size="touch"
            disabled={busy || uploadingImage}
          >
            {busy
              ? "Saving…"
              : uploadingImage
                ? "Uploading image…"
                : "Save specialist profile"}
          </Button>
        </div>
      </Form>
    </Section>
  )
}

export function ProfilePage() {
  const router = useRouter()
  const account = usePortalAccount()
  const {
    data: profile = null,
    error,
    retry,
    setData: setProfile,
  } = useAsyncResource((signal) => getProfile(signal), [], {
    fallbackError: "Your changes could not be saved. Try again.",
  })
  const [uploadingImage, setUploadingImage] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editor, setEditor] = useState<
    "personal" | "contact" | "about" | "specialist" | "images" | null
  >(null)
  const user = profile?.user || account
  const saved = (data: Profile) => {
    setProfile(data)
    setEditor(null)
  }
  return (
    <>
      <ProfileOverview
        user={user}
        profile={profile}
        error={error}
        onRetry={retry}
        onEditPersonal={() => setEditor("personal")}
        onEditContact={() => setEditor("contact")}
        onEditAbout={() => setEditor("about")}
        onEditSpecialist={() => setEditor("specialist")}
        onEditSecurity={() => router.push("/settings")}
        onEditImages={() => setEditor("images")}
      />
      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open && !uploadingImage && !saving) setEditor(null)
        }}
      >
        <DialogContent
          onEscapeKeyDown={(event) => {
            if (uploadingImage || saving) event.preventDefault()
          }}
          onPointerDownOutside={(event) => {
            if (uploadingImage || saving) event.preventDefault()
          }}
          className="max-h-[calc(100dvh-32px)] w-[min(820px,calc(100vw-32px))] max-w-[820px] overflow-y-auto rounded-2xl p-0"
        >
          <DialogTitle className="sr-only">
            {editor === "images"
              ? "Profile photo & banner"
              : editor === "specialist"
                ? "Edit specialist profile"
                : editor === "about"
                  ? "Edit about"
                  : editor === "contact"
                    ? "Edit contact information"
                    : "Edit personal details"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Update your profile information and save your changes.
          </DialogDescription>
          <div className="[&>section]:rounded-none [&>section]:border-0">
            {editor === "images" && profile && (
              <ProfileImagesEditor
                profile={profile}
                onApplied={setProfile}
                onClose={() => setEditor(null)}
                onUploadingChange={setUploadingImage}
              />
            )}
            {(editor === "personal" || editor === "contact") && profile && (
              <PersonalDetails
                key={editor}
                profile={profile}
                onSaved={saved}
                contactOnly={editor === "contact"}
                onBusyChange={setSaving}
              />
            )}
            {editor === "about" && profile && (
              <AboutEditor
                profile={profile}
                onSaved={saved}
                onBusyChange={setSaving}
              />
            )}
            {editor === "specialist" && profile?.specialist && (
              <SpecialistEditor
                specialist={profile.specialist}
                onSaved={saved}
                onUploadingChange={setUploadingImage}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
