"use client"

import { useState, useSyncExternalStore, type FormEvent } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { supportEmail } from "@/lib/support-contact"
import { ApiError, requestPasswordReset, resetPassword } from "../api/auth-api"
import { requestErrorMessage } from "../api/auth-errors"
import { FieldError, PasswordField, TextField } from "../components/auth-fields"
import { AuthHeader } from "../components/auth-header"
import { AuthLayout } from "../components/auth-layout"
import {
  getAuthCopy,
  getStoredAuthLanguage,
  storeAuthLanguage,
  type AuthCopy,
} from "../content/auth-copy"
import { newPasswordIssue } from "../model/schema"
import type { AuthLanguage, AuthPortal } from "../model/types"
import { focusOutline } from "../styles/auth-styles"

function subscribeLanguage(onChange: () => void) {
  window.addEventListener("storage", onChange)
  return () => window.removeEventListener("storage", onChange)
}

function getServerLanguage(): AuthLanguage {
  return "en"
}

export function PasswordRecoveryPage({
  portal,
  reset = false,
}: {
  portal: AuthPortal
  reset?: boolean
}) {
  const storedLanguage = useSyncExternalStore(
    subscribeLanguage,
    getStoredAuthLanguage,
    getServerLanguage,
  )
  const [selectedLanguage, setLanguage] = useState<AuthLanguage | null>(null)
  const language = selectedLanguage ?? storedLanguage
  const copy = getAuthCopy(language)
  const workforce = portal === "workforce"

  return (
    <AuthLayout
      language={language}
      header={
        <AuthHeader
          copy={copy}
          language={language}
          onLanguageChange={(next) => {
            setLanguage(next)
            storeAuthLanguage(next)
          }}
          workforce={workforce}
        />
      }
      footer={
        <footer className="px-6 pb-5 text-left text-xs text-[#8a9dbb] sm:px-8">
          © 2026 Converyn Inc. All rights reserved.
        </footer>
      }
    >
      <div className="auth-form-enter w-full max-w-[480px] rounded-2xl border border-[#dce4ee] bg-card px-14 pt-14 pb-12 shadow-[0_12px_40px_rgba(24,48,78,0.06)] max-[420px]:px-8">
        <h1 className="text-center text-[25px] leading-[1.1] font-bold tracking-[-0.03em] text-foreground">
          {copy.recoveryTitle}
        </h1>
        {reset ? (
          <ResetForm copy={copy} portal={portal} />
        ) : (
          <RequestForm copy={copy} portal={portal} />
        )}
        <p className="mt-6 text-center text-sm">
          <Link
            href={workforce ? "/internal/login" : "/login"}
            className={`font-semibold text-[#253f8c] underline-offset-2 hover:underline ${focusOutline}`}
          >
            {copy.backToSignIn}
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

function recoveryError(error: unknown, copy: AuthCopy) {
  if (error instanceof ApiError && error.status === 429)
    return copy.emailActionRateLimited
  return requestErrorMessage(error, "login", copy)
}

function RequestForm({ copy, portal }: { copy: AuthCopy; portal: AuthPortal }) {
  const [email, setEmail] = useState("")
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [error, setError] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const address = email.trim()
    if (!address) return setError(copy.emailRequired)
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return setError(copy.emailInvalid)
    setPending(true)
    setError("")
    try {
      await requestPasswordReset(address)
      setSent(true)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404)
        setUnavailable(true)
      else setError(recoveryError(error, copy))
    } finally {
      setPending(false)
    }
  }

  if (sent)
    return (
      <>
        <p className="mt-4 text-sm leading-6 text-[#5b709e]" role="status">
          {copy.resetLinkSent}
        </p>
        <p className="mt-2 text-sm leading-6 text-[#5b709e]">
          {portal === "workforce"
            ? copy.recoveryWorkforceHelp
            : copy.recoveryClientHelp}
        </p>
        {portal === "client" && (
          <Button asChild variant="link" className="px-0">
            <a href={`mailto:${supportEmail}`}>{copy.recoveryEmailSupport}</a>
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full"
          onClick={() => setSent(false)}
        >
          {copy.requestNewLink}
        </Button>
      </>
    )
  if (unavailable)
    return (
      <>
        <p className="mt-4 text-sm leading-6 text-[#5b709e]" role="status">
          {portal === "workforce"
            ? copy.recoveryWorkforceBody
            : copy.recoveryClientBody}
        </p>
        {portal === "client" && (
          <Button asChild variant="brand" className="mt-6 h-[46px] w-full">
            <a href={`mailto:${supportEmail}`}>{copy.recoveryEmailSupport}</a>
          </Button>
        )}
      </>
    )

  return (
    <>
      <p className="mt-4 text-sm leading-6 text-[#5b709e]">
        {copy.recoveryInstructions}
      </p>
      <Form
        className="mt-5 grid gap-3"
        noValidate
        onSubmit={(event) => void submit(event)}
        aria-busy={pending}
      >
        <TextField
          id="recovery-email"
          label={copy.emailAddress}
          type="email"
          value={email}
          onChange={(value) => {
            setEmail(value)
            setError("")
          }}
          autoComplete="email"
          placeholder="name@example.com"
          maxLength={254}
          error={error}
        />
        <Button
          type="submit"
          variant="brand"
          className="h-[46px]"
          disabled={pending}
        >
          {pending ? copy.emailActionPending : copy.sendResetLink}
        </Button>
      </Form>
    </>
  )
}

function subscribeToResetToken(onChange: () => void) {
  window.addEventListener("hashchange", onChange)
  return () => window.removeEventListener("hashchange", onChange)
}

function readResetToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? ""
}

function ResetForm({ copy, portal }: { copy: AuthCopy; portal: AuthPortal }) {
  const token = useSyncExternalStore(
    subscribeToResetToken,
    readResetToken,
    () => null,
  )
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [pending, setPending] = useState(false)
  const [complete, setComplete] = useState(false)
  const [invalidLink, setInvalidLink] = useState(false)
  const [passwordError, setPasswordError] = useState("")
  const [confirmationError, setConfirmationError] = useState("")
  const [submitError, setSubmitError] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !token) return
    const issue = password
      ? newPasswordIssue(password, copy)
      : copy.passwordRequired
    const mismatch = !confirmation
      ? copy.confirmRequired
      : confirmation !== password
        ? copy.passwordMismatch
        : ""
    setPasswordError(issue ?? "")
    setConfirmationError(mismatch)
    if (issue || mismatch) return

    setPending(true)
    setSubmitError("")
    try {
      await resetPassword(token, password)
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      )
      setPassword("")
      setConfirmation("")
      setComplete(true)
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 400 || error.status === 404)
      )
        setInvalidLink(true)
      else setSubmitError(recoveryError(error, copy))
    } finally {
      setPending(false)
    }
  }

  if (complete)
    return (
      <p className="mt-4 text-sm leading-6 text-[#5b709e]" role="status">
        {copy.resetComplete}
      </p>
    )
  if (token === null)
    return (
      <p className="mt-4 text-sm text-[#5b709e]" role="status">
        {copy.emailActionPending}
      </p>
    )
  if (invalidLink || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return (
      <div className="mt-4 text-center text-sm leading-6 text-[#5b709e]">
        <p role="status">{copy.resetLinkInvalid}</p>
        <Button asChild variant="brand" className="mt-5 h-[46px] w-full">
          <Link
            href={
              portal === "workforce"
                ? "/forgot-password?portal=workforce"
                : "/forgot-password"
            }
          >
            {copy.requestNewLink}
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <Form
      className="mt-5 grid gap-3"
      noValidate
      onSubmit={(event) => void submit(event)}
      aria-busy={pending}
    >
      <PasswordField
        id="reset-password"
        label={copy.newPassword}
        value={password}
        onChange={(value) => {
          setPassword(value)
          setPasswordError("")
        }}
        autoComplete="new-password"
        helperText={copy.passwordHint}
        error={passwordError}
        copy={copy}
      />
      <PasswordField
        id="confirm-reset-password"
        label={copy.confirmPassword}
        value={confirmation}
        onChange={(value) => {
          setConfirmation(value)
          setConfirmationError("")
        }}
        autoComplete="new-password"
        error={confirmationError}
        copy={copy}
      />
      <FieldError id="reset-password-form" message={submitError} />
      <Button
        type="submit"
        variant="brand"
        className="h-[46px]"
        disabled={pending}
      >
        {pending ? copy.emailActionPending : copy.resetPasswordButton}
      </Button>
    </Form>
  )
}
