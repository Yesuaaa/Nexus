"use client"

import { useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { supportEmail } from "@/lib/support-contact"
import { AuthHeader } from "../components/auth-header"
import { AuthLayout } from "../components/auth-layout"
import {
  getAuthCopy,
  getStoredAuthLanguage,
  storeAuthLanguage,
} from "../content/auth-copy"
import type { AuthLanguage, AuthPortal } from "../model/types"
import { focusOutline } from "../styles/auth-styles"

function subscribeLanguage(onChange: () => void) {
  window.addEventListener("storage", onChange)
  return () => window.removeEventListener("storage", onChange)
}

function getServerLanguage(): AuthLanguage {
  return "en"
}

/**
 * There is no self-service reset: client accounts go through support, and team
 * accounts are reset by a Superadmin in Account Management.
 */
export function PasswordRecoveryPage({ portal }: { portal: AuthPortal }) {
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
      centered
      language={language}
      visual={null}
      header={
        <AuthHeader
          copy={copy}
          language={language}
          onLanguageChange={(next) => {
            setLanguage(next)
            storeAuthLanguage(next)
          }}
          workforce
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
        <p className="mt-4 text-sm leading-6 text-[#5b709e]">
          {workforce ? copy.recoveryWorkforceBody : copy.recoveryClientBody}
        </p>
        {!workforce && (
          <>
            <Button asChild variant="brand" className="mt-6 h-[46px] w-full">
              <a href={`mailto:${supportEmail}`}>{copy.recoveryEmailSupport}</a>
            </Button>
            <p className="mt-2 text-center text-xs text-[#5b709e]">
              {supportEmail}
            </p>
          </>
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
