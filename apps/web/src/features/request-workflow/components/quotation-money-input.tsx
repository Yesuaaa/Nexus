"use client"

import { FormInput } from "@/components/ui/form-input"
import {
  decimalMoneyValue,
  formatMoneyInput,
  moneyInputCaret,
} from "@/lib/money-input"

import { useState } from "react"
import { parseMoneyInput } from "../model/quotation-money"

export function QuotationMoneyInput({
  name,
  label,
  currency,
  defaultValue = "",
  min = 0,
  max = 999999999,
  showCurrency = true,
}: {
  name: string
  label: string
  currency: string
  defaultValue?: string
  min?: number
  max?: number
  showCurrency?: boolean
}) {
  const [raw, setRaw] = useState(defaultValue)
  return (
    <span className="relative flex min-w-0 items-center">
      {showCurrency && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 hidden text-[11px] font-semibold text-[color:var(--portal-muted-foreground,#738096)] @[260px]:block"
        >
          {currency}
        </span>
      )}
      <input type="hidden" name={name} value={decimalMoneyValue(raw)} />
      <FormInput
        name={`${name}Display`}
        aria-label={label}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        required
        data-money-min={min}
        data-money-max={max}
        placeholder="0.00"
        value={formatMoneyInput(raw)}
        className={
          showCurrency ? "tabular-nums @[260px]:pl-12" : "tabular-nums"
        }
        onChange={(event) => {
          const input = event.currentTarget
          const next = parseMoneyInput(input.value)
          if (next === null) return
          const position = input.selectionStart ?? input.value.length
          const characters = input.value
            .slice(0, position)
            .replace(/,/g, "").length
          const formatted = formatMoneyInput(next)
          const caret = moneyInputCaret(formatted, characters)
          input.setCustomValidity("")
          setRaw(next)
          requestAnimationFrame(() => {
            if (document.activeElement === input)
              input.setSelectionRange(caret, caret)
          })
        }}
        onBlur={() => {
          if (raw) setRaw(decimalMoneyValue(raw))
        }}
      />
    </span>
  )
}
