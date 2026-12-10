"use client"

import { FormTextarea } from "@/components/ui/form-input"

import { Form } from "@/components/ui/form"

import { useRef, useState } from "react"
import { FileText, Upload, X } from "lucide-react"
import { sileo } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import type { WorkflowControls } from "../hooks/use-request-workflow"
import type { WorkflowFile, WorkflowRequirement } from "../model/workflow"
import { AttachmentPreview, attachmentAccept } from "./attachment-preview"
import { WorkflowField, workflowButton } from "./workflow-primitives"

export function RequirementResponseForm({
  requirement,
  workflowFiles,
  controls,
}: {
  requirement: WorkflowRequirement
  workflowFiles: WorkflowFile[]
  controls: WorkflowControls
}) {
  const [files, setFiles] = useState<File[]>([])
  const [skippedFileIds, setSkippedFileIds] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const uploads = useRef(new Map<File, string>())
  const inFlight = useRef(false)
  const busy = submitting || controls.busy
  // Files from a rejected response. They are resent unless the client skips
  // them; the response replaces the rejected attachments on the server, but
  // skipped files stay in the request's file history for the department.
  const previousFileIds = requirement.fileIds?.length
    ? requirement.fileIds
    : requirement.fileId
      ? [requirement.fileId]
      : []
  const retainedFileIds = previousFileIds.filter(
    (id) => !skippedFileIds.includes(id),
  )
  const skippedCount = previousFileIds.length - retainedFileIds.length
  const fileCount = retainedFileIds.length + files.length

  return (
    <Form
      className="grid gap-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (inFlight.current || controls.busy) return
        const form = event.currentTarget
        const submission = String(new FormData(form).get("submission") || "")
        if (!submission.trim() && !fileCount) {
          sileo.error({ title: "Enter a response or attach 1–5 files" })
          return
        }
        inFlight.current = true
        setSubmitting(true)
        try {
          const fileIds: string[] = [...retainedFileIds]
          for (const file of files) {
            let id = uploads.current.get(file)
            if (!id) {
              const uploaded = await controls.attach(file, true)
              if (!uploaded) return
              id = uploaded.id
              uploads.current.set(file, id)
            }
            fileIds.push(id)
          }
          if (
            await controls.act({
              type: "SUBMIT_REQUIREMENT",
              requirementId: requirement.id,
              submission,
              ...(fileIds.length ? { fileIds } : {}),
            })
          ) {
            form.reset()
            setFiles([])
            setSkippedFileIds([])
            uploads.current.clear()
          }
        } finally {
          inFlight.current = false
          setSubmitting(false)
        }
      }}
    >
      <WorkflowField label="Your response">
        <FormTextarea
          name="submission"
          rows={2}
          maxLength={4000}
          defaultValue={requirement.submission || ""}
          disabled={busy}
          placeholder="Enter details or notes for the team…"
          className="min-h-[84px] text-xs"
        />
      </WorkflowField>
      <WorkflowField
        label={
          <span className="flex items-center justify-between gap-2">
            <span>Supporting documents (1–5 files)</span>
            <Pill tone="info">{fileCount}/5</Pill>
          </span>
        }
        asGroup
      >
        <div className="grid gap-2">
          <input
            ref={inputRef}
            type="file"
            multiple
            aria-label="Upload documents"
            accept={attachmentAccept}
            disabled={busy || fileCount >= 5}
            className="sr-only"
            onChange={(event) => {
              const selected = Array.from(event.currentTarget.files || [])
              event.currentTarget.value = ""
              const additions = selected.filter(
                (file) =>
                  !files.some(
                    (existing) =>
                      existing.name === file.name &&
                      existing.size === file.size &&
                      existing.lastModified === file.lastModified,
                  ),
              )
              if (fileCount + additions.length > 5) {
                sileo.error({
                  title: "Attach up to 5 files per response",
                  ...(retainedFileIds.length
                    ? {
                        description:
                          "To make room, don't resubmit a previously submitted file.",
                      }
                    : {}),
                })
                return
              }
              if (
                additions.some(
                  (file) =>
                    !file.size ||
                    file.size > 5 * 1024 * 1024 ||
                    !attachmentAccept
                      .split(",")
                      .some((extension) =>
                        file.name.toLowerCase().endsWith(extension),
                      ),
                )
              ) {
                sileo.error({
                  title: "Choose supported documents",
                  description:
                    "Select nonempty PDF, Word, PNG, JPEG or text files up to 5 MB each.",
                })
                return
              }
              setFiles([...files, ...additions])
            }}
          />
          {retainedFileIds.map((fileId) => {
            const name =
              workflowFiles.find((item) => item.id === fileId)?.name ||
              "Previously submitted file"
            return (
              <div
                key={fileId}
                className="flex min-w-0 items-center gap-2.5 rounded-lg border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,white)] p-2.5"
              >
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-md border border-[color:var(--portal-border,#d8e1ef)] text-[color:var(--portal-selected-text,#203f8c)]"
                  aria-hidden="true"
                >
                  <FileText size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className="m-0 truncate text-xs font-medium text-[color:var(--portal-foreground,#182235)]"
                    title={name}
                  >
                    {name}
                  </p>
                  <p className="m-0 text-[10px] font-normal text-[color:var(--portal-secondary-text,#52627a)]">
                    Previously submitted
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="size-8 shrink-0 p-0 text-[color:var(--portal-muted-foreground,#8791a2)]"
                  aria-label={`Don't resubmit ${name}`}
                  title={`Don't resubmit ${name}`}
                  disabled={busy}
                  onClick={() => setSkippedFileIds([...skippedFileIds, fileId])}
                >
                  <X size={15} aria-hidden="true" />
                </Button>
              </div>
            )
          })}
          {skippedCount > 0 && (
            <Button
              type="button"
              variant="link"
              className="h-auto w-fit p-0 text-[11px]"
              disabled={busy || skippedCount + fileCount > 5}
              onClick={() => setSkippedFileIds([])}
            >
              Resubmit {skippedCount} skipped{" "}
              {skippedCount === 1 ? "file" : "files"}
            </Button>
          )}
          {previousFileIds.length > 0 && (
            <p className="m-0 text-[11px] font-normal text-[color:var(--portal-secondary-text,#52627a)]">
              Earlier files stay in this request&apos;s file history, even if
              you don&apos;t resubmit them.
            </p>
          )}
          {files.map((file, index) => (
            <AttachmentPreview
              key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
              file={file}
              compact
              disabled={busy}
              onRemove={() => {
                uploads.current.delete(file)
                setFiles(files.filter((item) => item !== file))
              }}
            />
          ))}
          <div className="rounded-lg border border-dashed border-[color:var(--portal-border,#d4ddeb)] bg-[var(--portal-control-surface,#f5f6f9)] p-3">
            <Button
              type="button"
              variant="outline"
              disabled={busy || fileCount >= 5}
              className="h-9 w-fit gap-2 border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,white)] px-3 text-xs text-[color:var(--portal-selected-text,#203f8c)]"
              onClick={() => inputRef.current?.click()}
            >
              <Upload size={16} aria-hidden="true" />
              {files.length ? "Add documents" : "Upload documents"}
            </Button>
          </div>
          <span
            role="status"
            className="text-[11px] font-normal text-[color:var(--portal-secondary-text,#52627a)]"
          >
            {busy
              ? "Uploading or saving…"
              : retainedFileIds.length
                ? `${retainedFileIds.length} previously submitted ${retainedFileIds.length === 1 ? "file" : "files"} will be resubmitted. ${fileCount}/5 files total. Up to 5 MB each.`
                : files.length
                  ? `${fileCount}/5 files · Ready to submit. Up to 5 MB each.`
                  : "PDF, Word, PNG, JPEG or text. Up to 5 files, 5 MB each. Enter a response or attach files."}
          </span>
        </div>
      </WorkflowField>
      <Button variant="brand" className={workflowButton} disabled={busy}>
        Submit requirement
      </Button>
    </Form>
  )
}
