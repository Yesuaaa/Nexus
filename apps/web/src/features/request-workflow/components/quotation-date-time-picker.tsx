"use client"

import { DateInput } from "@/components/ui/date-input"
import { useState } from "react"
import { meetingInputValue } from "@/features/request-conversations/model/meeting-time"

export function QuotationDateTimePicker({
  value,
  timeZone,
  onChange,
}: {
  /** Clock time in `timeZone`, as `YYYY-MM-DDTHH:mm`. */
  value: string
  timeZone: string
  onChange: (value: string) => void
}) {
  const [now] = useState(() => Date.now())
  const saved = value ? new Date(value) : null
  const label =
    saved && Number.isFinite(saved.getTime())
      ? `Valid until ${saved.toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}`
      : "Choose validity date and time"
  return (
    <div data-quotation-validity className="w-full min-w-0 [&>div>button]:h-10">
      <DateInput
        triggerLabel={
          saved && Number.isFinite(saved.getTime())
            ? saved.toLocaleString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })
            : "Select date & time"
        }
        type="datetime-local"
        name="validUntil"
        aria-label="Valid until"
        title={label}
        value={value}
        min={meetingInputValue(new Date(now + 60_000), timeZone)}
        max={meetingInputValue(new Date(now + 366 * 86_400_000), timeZone)}
        timeZone={timeZone}
        onDateSelect={onChange}
      />
    </div>
  )
}
