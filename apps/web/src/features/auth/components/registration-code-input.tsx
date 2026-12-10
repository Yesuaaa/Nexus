import { useState, type ClipboardEvent, type MouseEvent } from "react"

import { FormInput } from "@/components/ui/form-input"
import { cn } from "@/lib/utils"
import { registrationCodeLength } from "../model/schema"

export function RegistrationCodeInput({
  id,
  value,
  onValueChange,
  invalid,
}: {
  id: string
  value: string
  onValueChange: (value: string) => void
  invalid: boolean
}) {
  const [caret, setCaret] = useState(0)
  const activeSlot = Math.min(caret, registrationCodeLength - 1)

  function selectSlot(event: MouseEvent<HTMLInputElement>) {
    if (event.detail !== 1 || event.shiftKey) return

    const input = event.currentTarget
    const { left, width } = input.getBoundingClientRect()
    const slot = Math.floor(
      ((event.clientX - left) / width) * registrationCodeLength,
    )
    const start = Math.max(0, Math.min(slot, value.length))
    input.setSelectionRange(start, Math.min(start + 1, value.length))
    setCaret(start)
  }

  function pasteDigits(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    const digits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, registrationCodeLength)
    if (!digits) return

    const input = event.currentTarget
    const fullCode = digits.length === registrationCodeLength
    const start = fullCode ? 0 : (input.selectionStart ?? value.length)
    const end = fullCode ? value.length : (input.selectionEnd ?? start)
    const available = registrationCodeLength - value.length + end - start
    const inserted = digits.slice(0, available)
    input.setRangeText(inserted, start, end, "end")
    onValueChange(input.value)
    setCaret(start + inserted.length)
  }

  return (
    <div className="group relative grid grid-cols-6 gap-2">
      <FormInput
        id={id}
        type="text"
        className="absolute inset-0 z-10 h-full cursor-text p-0 text-base opacity-0"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={registrationCodeLength}
        autoFocus
        required
        value={value}
        onFocus={(event) => {
          event.currentTarget.setSelectionRange(value.length, value.length)
          setCaret(value.length)
        }}
        onChange={(event) => {
          const input = event.currentTarget
          const digits = input.value
            .replace(/\D/g, "")
            .slice(0, registrationCodeLength)
          onValueChange(digits)
          setCaret(
            Math.min(input.selectionStart ?? digits.length, digits.length),
          )
        }}
        onSelect={(event) =>
          setCaret(event.currentTarget.selectionStart ?? value.length)
        }
        onClick={selectSlot}
        onPaste={pasteDigits}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
      />
      {Array.from({ length: registrationCodeLength }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          data-slot="verification-code-digit"
          className={cn(
            "grid h-11 min-w-0 place-items-center rounded-lg border bg-white text-base font-semibold tabular-nums",
            invalid
              ? "border-[color:var(--portal-danger-border,#d64557)]"
              : "border-[color:var(--portal-control-border,#d6dfec)]",
            index === activeSlot &&
              "group-focus-within:ring-2 group-focus-within:ring-[#253f8c] group-focus-within:ring-offset-1",
          )}
        >
          {value[index]}
        </span>
      ))}
    </div>
  )
}
