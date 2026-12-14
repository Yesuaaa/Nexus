"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  ApiError,
  clearToken,
  getCurrentAccount,
  getToken,
} from "../api/auth-api"
import { AuthLayout } from "../components/auth-layout"
import { AuthContent } from "../components/auth-form"
import { AuthHeader } from "../components/auth-header"
import { ClientPhotoPanel } from "../components/auth-visuals"
import {
  getAuthCopy,
  getStoredAuthLanguage,
  storeAuthLanguage,
} from "../content/auth-copy"
import type {
  Account,
  AuthLanguage,
  AuthMode,
  AuthPortal,
} from "../model/types"
import { landingPathForRole } from "../model/auth-portal"
import { takeReturnPath } from "../model/return-path"
import { withInquiryService } from "@/features/public-services/model/service-inquiry-link"
import { LegalFooter } from "@/features/legal/components/legal-footer"
import { staffLoginCanvasClass } from "../styles/auth-styles"

function authDestination(account: Account, inquiryService?: string) {
  const returnPath = takeReturnPath(account)
  return account.role === "USER" && inquiryService
    ? withInquiryService("/services", inquiryService)
    : (returnPath ?? landingPathForRole(account.role))
}

function subscribeLanguage(onChange: () => void) {
  window.addEventListener("storage", onChange)
  return () => window.removeEventListener("storage", onChange)
}

function getServerLanguage(): AuthLanguage {
  return "en"
}

function hasStoredSession() {
  return Boolean(getToken())
}

function getServerSession() {
  return false
}

export function AuthPage({
  mode,
  portal = "client",
  inquiryService,
}: {
  mode: AuthMode
  portal?: AuthPortal
  inquiryService?: string
}) {
  const router = useRouter()
  const hasSession = useSyncExternalStore(
    subscribeLanguage,
    hasStoredSession,
    getServerSession,
  )
  const [guest, setGuest] = useState(false)
  const [error, setError] = useState(false)
  const [revision, setRevision] = useState(0)
  const staffLogin = portal === "workforce" && mode === "login"
  const language = useSyncExternalStore(
    subscribeLanguage,
    getStoredAuthLanguage,
    getServerLanguage,
  )
  const copy = getAuthCopy(language)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(async () => {
        if (!active) return false
        if (!getToken()) {
          setGuest(true)
          return false
        }
        return await getCurrentAccount()
      })
      .then((session) => {
        if (active && session)
          router.replace(authDestination(session.user, inquiryService))
      })
      .catch((reason: unknown) => {
        if (!active) return
        if (reason instanceof ApiError && reason.status === 401) {
          clearToken()
          setGuest(true)
        } else {
          setError(true)
        }
      })
    return () => {
      active = false
    }
  }, [router, revision, inquiryService])

  // Public content is useful before hydration. Existing sessions still go
  // through the server account check before entering the protected portal.
  if (guest || !hasSession)
    return (
      <AuthFormPage
        mode={mode}
        portal={portal}
        inquiryService={inquiryService}
      />
    )
  return (
    <main
      lang={language}
      className={cn(
        "grid min-h-dvh place-content-center px-6 text-center text-sm text-[#5a6f95]",
        staffLogin ? staffLoginCanvasClass : "bg-[var(--portal-canvas)]",
      )}
    >
      <div
        className={cn("grid gap-4", staffLogin && "rounded-3xl bg-card p-8")}
      >
        <h1 className="m-0 text-xl font-semibold text-[#203f8c]">
          {mode === "register"
            ? copy.createAccountButton
            : portal === "workforce"
              ? copy.teamPortal
              : copy.loginTitle}
        </h1>
        {error ? (
          <>
            <p role="alert" className="m-0">
              {copy.sessionCheckFailed}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setError(false)
                setRevision((value) => value + 1)
              }}
            >
              {copy.tryAgain}
            </Button>
          </>
        ) : (
          <p role="status">{copy.checkingSession}</p>
        )}
      </div>
    </main>
  )
}

function AuthFormPage({
  mode,
  portal,
  inquiryService,
}: {
  mode: AuthMode
  portal: AuthPortal
  inquiryService?: string
}) {
  const router = useRouter()
  const storedLanguage = useSyncExternalStore(
    subscribeLanguage,
    getStoredAuthLanguage,
    getServerLanguage,
  )
  const [selectedLanguage, setLanguage] = useState<AuthLanguage | null>(null)
  const language = selectedLanguage ?? storedLanguage
  const copy = getAuthCopy(language)

  function onLoggedIn(account: Account) {
    router.replace(authDestination(account, inquiryService))
  }

  function changeLanguage(next: AuthLanguage) {
    setLanguage(next)
    storeAuthLanguage(next)
  }

  return (
    <AuthLayout
      language={language}
      staffLogin={portal === "workforce" && mode === "login"}
      visual={
        portal === "client" ? (
          <ClientPhotoPanel copy={copy} mode={mode} />
        ) : null
      }
      header={
        <AuthHeader
          copy={copy}
          language={language}
          onLanguageChange={changeLanguage}
          showBrand={false}
          variant={portal === "workforce" ? "staff-login" : "client"}
        />
      }
      footer={
        <LegalFooter
          privacyLabel={copy.privacy}
          termsLabel={copy.terms}
          rightsLabel={copy.rightsReserved}
          className={
            portal === "workforce"
              ? "px-6 pb-6 sm:px-10 [&>div]:gap-2 min-[1050px]:[&>div]:flex-row-reverse min-[1050px]:[&>div]:justify-between"
              : "mx-6 border-t border-[#e0e7ef] py-4 sm:mx-7 [&>div]:flex-wrap [&>div]:gap-x-4 sm:[&>div]:flex-row-reverse sm:[&>div]:justify-between"
          }
        />
      }
    >
      <AuthContent
        key={`${portal}-${mode}`}
        mode={mode}
        portal={portal}
        copy={copy}
        inquiryService={inquiryService}
        onLoggedIn={onLoggedIn}
      />
    </AuthLayout>
  )
}
