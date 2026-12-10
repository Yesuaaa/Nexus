import { useRef, type FocusEvent } from "react"
import Link from "next/link"
import { FormInput } from "@/components/ui/form-input"
import { PasswordInput } from "@/components/ui/password-input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import type { AuthCopy } from "../content/auth-copy"
import { fieldClass, labelClass } from "../styles/auth-styles"

const compactLabelClass = "text-xs font-semibold text-foreground"

export function FieldError({
  id,
  message,
  muted = false,
}: {
  id: string
  message?: string
  muted?: boolean
}) {
  return (
    <p
      id={`${id}-error`}
      className={cn(
        "-mt-0.5 text-xs leading-[1.4] break-words empty:sr-only",
        muted ? "text-[#52688d]" : "text-[#a92d43]",
      )}
      aria-live="polite"
      aria-atomic="true"
    >
      {message}
    </p>
  )
}

export function Brand({ className }: { className?: string }) {
  return (
    <img
      className={cn("-mb-1 block h-[75px] w-[134px] object-contain", className)}
      src="/auth/converyn-logo-w-text.svg"
      alt="Converyn"
      width={134}
      height={67}
      fetchPriority="high"
    />
  )
}

export function TextField({
  id,
  label,
  type,
  value,
  onChange,
  onBlur,
  onFocus,
  autoComplete,
  placeholder,
  error,
  minLength,
  maxLength,
  compact = false,
}: {
  id: string
  label: string
  type: "text" | "tel" | "email"
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  onFocus?: () => void
  autoComplete: string
  placeholder: string
  error?: string
  minLength?: number
  maxLength?: number
  compact?: boolean
}) {
  return (
    <div className={cn(fieldClass, compact && "gap-1")}>
      <Label className={compact ? compactLabelClass : labelClass} htmlFor={id}>
        {label}
      </Label>
      <FormInput
        className={compact ? "h-11" : "h-12"}
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        onFocus={onFocus}
        autoComplete={autoComplete}
        placeholder={placeholder}
        minLength={minLength}
        maxLength={maxLength}
        required
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <FieldError id={id} message={error} />
    </div>
  )
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  onBlur,
  onFocus,
  autoComplete,
  minLength,
  error,
  helperText,
  recoveryHref,
  copy,
  compact = false,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  onFocus?: () => void
  autoComplete: string
  minLength?: number
  error?: string
  helperText?: string
  recoveryHref?: string
  copy: AuthCopy
  compact?: boolean
}) {
  const fieldRef = useRef<HTMLDivElement>(null)
  function handleFieldBlur(event: FocusEvent<HTMLDivElement>) {
    if (!fieldRef.current?.contains(event.relatedTarget as Node | null)) {
      onBlur?.()
    }
  }
  return (
    <div
      className={cn(fieldClass, compact && "gap-1")}
      ref={fieldRef}
      onBlur={handleFieldBlur}
    >
      <div className="flex items-baseline justify-between gap-3">
        <Label
          className={compact ? compactLabelClass : labelClass}
          htmlFor={id}
        >
          {label}
        </Label>
        {recoveryHref && (
          <Link
            className={cn(
              "text-[#1452ad] no-underline hover:underline",
              compact ? "text-xs font-medium" : "text-[13px] font-semibold",
            )}
            href={recoveryHref}
          >
            {copy.forgotPassword}
          </Link>
        )}
      </div>
      <PasswordInput
        className={compact ? "h-11" : "h-12"}
        id={id}
        showLabel={`${copy.showPassword} ${label.toLowerCase()}`}
        hideLabel={`${copy.hidePassword} ${label.toLowerCase()}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        autoComplete={autoComplete}
        minLength={minLength}
        aria-invalid={Boolean(error)}
        aria-describedby={error || helperText ? `${id}-error` : undefined}
        required
      />
      <FieldError
        id={id}
        message={error ?? helperText}
        muted={!error && Boolean(helperText)}
      />
    </div>
  )
}
