"use client"

import Link from "next/link"
import { LogOut, Moon, Receipt, Sun, UserRound, Settings } from "lucide-react"
import { sileo } from "@/lib/toast"
import { usePreferences } from "@/features/settings/providers/preferences-provider"
import { iconButtonClass } from "@/components/layout/styles"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { dropdownMenuClass } from "@/components/ui/dropdown-styles"
import { usePortalAccount } from "../providers/account-context"

export function AccountMenu({ onSignOut }: { onSignOut: () => void }) {
  const account = usePortalAccount()
  const { appearance, savingAppearance, updateAppearance } = usePreferences()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={`${iconButtonClass} data-[state=open]:outline-none data-[state=open]:focus-visible:outline-none`}
          aria-label="Account menu"
        >
          <UserRound size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className={`${dropdownMenuClass} w-72 max-w-[calc(100vw-24px)] text-xs`}
      >
        <DropdownMenuLabel className="px-3 py-2 font-normal">
          <p className="break-words text-xs leading-5 font-semibold text-foreground">
            {account.fullName?.trim() || "My account"}
          </p>
          <p className="mt-0.5 break-all text-[11px] leading-4 text-muted-foreground">
            {account.email}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          asChild
          className="min-h-[38px] cursor-pointer rounded-md px-3 text-xs"
        >
          <Link href="/profile">
            <UserRound aria-hidden="true" />
            Profile
          </Link>
        </DropdownMenuItem>
        {account.role === "USER" && (
          <DropdownMenuItem
            asChild
            className="min-h-[38px] cursor-pointer rounded-md px-3 text-xs"
          >
            <Link href="/billing-logs">
              <Receipt aria-hidden="true" />
              Billing Logs
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          asChild
          className="min-h-[38px] cursor-pointer rounded-md px-3 text-xs"
        >
          <Link href="/settings">
            <Settings aria-hidden="true" />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          aria-label="Appearance"
          value={appearance}
          onValueChange={(value) => {
            if (value === "light" || value === "dark")
              void updateAppearance(value).catch(() => {
                sileo.error({ title: "Couldn’t save appearance" })
              })
          }}
        >
          <DropdownMenuRadioItem
            value="light"
            disabled={savingAppearance}
            className="min-h-[38px] gap-2 text-xs"
          >
            <Sun size={16} aria-hidden="true" /> Light Mode
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem
            value="dark"
            disabled={savingAppearance}
            className="min-h-[38px] gap-2 text-xs"
          >
            <Moon size={16} aria-hidden="true" /> Dark Mode
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="min-h-[38px] cursor-pointer rounded-md px-3 text-xs text-[var(--portal-danger,#f35b61)] focus:bg-[var(--portal-danger-hover,#fff0f1)] focus:text-[var(--portal-danger,#f35b61)]"
          onSelect={onSignOut}
        >
          <LogOut aria-hidden="true" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
