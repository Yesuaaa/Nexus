"use client"

import { useId, useRef, useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { DateInput } from "@/components/ui/date-input"
import { Form } from "@/components/ui/form"
import {
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import {
  createDecemberBenefitRelease,
  type PayrollRun,
} from "../../api/payroll-runs-api"

export function DecemberBenefitReleasePanel({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (run: PayrollRun) => void
}) {
  const formId = useId()
  const dateId = useId()
  const hintId = useId()
  const submitting = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [verifiedThrough, setVerifiedThrough] = useState("")
  const [today] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date()),
  )
  const year = today.slice(0, 4)
  const firstDate = `${year}-12-01`
  const cutoff = `${year}-12-24`
  const lastDate = today < cutoff ? today : cutoff
  const releaseAvailable = today >= firstDate
  const panel = useSidePanel(onClose)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !releaseAvailable || !panel.open) return
    submitting.current = true
    setPending(true)
    setError("")
    try {
      const run = await createDecemberBenefitRelease(verifiedThrough)
      panel.close(() => onCreated(run))
    } catch (reason) {
      const message = errorMessage(
        reason,
        "Could not create the December release.",
      )
      setError(message)
      sileo.error({ title: message })
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <SidePanel
      layout="responsive"
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      busy={pending}
    >
      <SidePanelHeader
        title="Create December Benefit Release"
        description="Create a draft for a separate December payout."
        closeLabel="Close December benefit release"
        closeDisabled={pending}
        wrapTitle
      />
      <SidePanelBody>
        <Form
          id={formId}
          onSubmit={submit}
          aria-busy={pending}
          className="grid gap-3"
        >
          {error && <Alert>{error}</Alert>}
          <div data-validation-field className="grid min-w-0 gap-1.5">
            <label htmlFor={dateId} className="text-xs font-medium">
              Verified December earnings through
            </label>
            <DateInput
              id={dateId}
              name="verifiedThrough"
              required
              value={verifiedThrough}
              onChange={(event) =>
                setVerifiedThrough(event.currentTarget.value)
              }
              onDateSelect={setVerifiedThrough}
              min={firstDate}
              max={lastDate}
              disabled={!releaseAvailable || pending}
              aria-describedby={hintId}
            />
            <p id={hintId} className="m-0 text-xs text-muted-foreground">
              {releaseAvailable
                ? "Choose the last date for which December earnings have been verified. Select an elapsed date through December 24."
                : "Dates become available on December 1 (Philippine time)."}
            </p>
          </div>
        </Form>
      </SidePanelBody>
      <SidePanelFooter>
        <SidePanelButton
          variant="secondary"
          onClick={() => panel.close()}
          disabled={pending}
        >
          Cancel
        </SidePanelButton>
        <SidePanelButton
          type="submit"
          form={formId}
          disabled={!releaseAvailable || pending}
        >
          {pending ? "Creating…" : "Create benefit release"}
        </SidePanelButton>
      </SidePanelFooter>
    </SidePanel>
  )
}
