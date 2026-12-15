import { useRef, type FocusEvent } from "react"
import Link from "next/link"
import { FormInput } from "@/components/ui/form-input"
import { PasswordInput } from "@/components/ui/password-input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import type { AuthCopy } from "../content/auth-copy"
import { fieldClass, labelClass } from "../styles/auth-styles"

const compactLabelClass = "text-xs font-semibold text-foreground"
const floatingLabelClass =
  "pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 bg-white px-1 text-sm font-medium text-[#65718a] transition-[top,font-size,color] duration-200 group-focus-within/floating:top-0 group-focus-within/floating:text-[10px] group-focus-within/floating:text-[#203f8c] group-has-[input:not(:placeholder-shown)]/floating:top-0 group-has-[input:not(:placeholder-shown)]/floating:text-[10px] group-has-[input:autofill]/floating:top-0 group-has-[input:autofill]/floating:text-[10px] group-has-[input:-webkit-autofill]/floating:top-0 group-has-[input:-webkit-autofill]/floating:text-[10px] motion-reduce:transition-none"

export function FieldError({
  id,
  message,
  muted = false,
  reserved = false,
}: {
  id: string
  message?: string
  muted?: boolean
  reserved?: boolean
}) {
  return (
    <p
      id={`${id}-error`}
      className={cn(
        "-mt-0.5 text-xs leading-[1.4] break-words",
        reserved ? "min-h-[1.05rem]" : "empty:sr-only",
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
      className={cn(
        "-mb-1 block h-[75px] w-[134px] origin-left scale-50 object-contain",
        className,
      )}
      src="/auth/exp-logo.svg"
      alt="EXP"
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
  floating = false,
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
  floating?: boolean
}) {
  return (
    <div className={cn(fieldClass, "relative", compact && "gap-1")}>
      {!floating && (
        <Label
          className={compact ? compactLabelClass : labelClass}
          htmlFor={id}
        >
          {label}
        </Label>
      )}
      <div
        data-shake-target
        className={cn(
          "group/floating relative min-w-0",
          floating && "auth-form-enter",
        )}
      >
        <FormInput
          className={cn(
            compact ? "h-11" : "h-12",
            floating &&
              "placeholder:text-transparent focus:placeholder:text-[#9aa8bb]",
          )}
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
        {floating && (
          <Label
            data-floating-label
            className={floatingLabelClass}
            htmlFor={id}
          >
            {label}
          </Label>
        )}
      </div>
      <FieldError id={id} message={error} reserved={floating} />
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
  floating = false,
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
  floating?: boolean
}) {
  const fieldRef = useRef<HTMLDivElement>(null)
  function handleFieldBlur(event: FocusEvent<HTMLDivElement>) {
    if (!fieldRef.current?.contains(event.relatedTarget as Node | null)) {
      onBlur?.()
    }
  }
  return (
    <div
      className={cn(fieldClass, "relative", compact && "gap-1")}
      ref={fieldRef}
      onBlur={handleFieldBlur}
    >
      {(!floating || recoveryHref) && (
        <div className="flex items-baseline justify-between gap-3">
          {!floating && (
            <Label
              className={compact ? compactLabelClass : labelClass}
              htmlFor={id}
            >
              {label}
            </Label>
          )}
          {recoveryHref && (
            <Link
              className={cn(
                "text-[#1452ad] no-underline hover:underline",
                floating && "ml-auto",
                compact ? "text-xs font-medium" : "text-[13px] font-semibold",
              )}
              href={recoveryHref}
            >
              {copy.forgotPassword}
            </Link>
          )}
        </div>
      )}
      <div
        data-shake-target
        className={cn(
          "group/floating relative min-w-0",
          floating && "auth-form-enter",
        )}
      >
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
          placeholder={floating ? " " : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={error || helperText ? `${id}-error` : undefined}
          required
        />
        {floating && (
          <Label
            data-floating-label
            className={floatingLabelClass}
            htmlFor={id}
          >
            {label}
          </Label>
        )}
      </div>
      <FieldError
        id={id}
        message={error ?? helperText}
        muted={!error && Boolean(helperText)}
        reserved={floating}
      />
    </div>
  )
}
