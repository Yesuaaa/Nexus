"use client"

import Link from "next/link"
import { useId, useState } from "react"
import { ChevronDown, LogOut, Receipt, UserRound, Settings } from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { Avatar } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  accountDropdownWidth,
  dropdownMenuClass,
  topbarDropdownMaxWidthClass,
  topbarDropdownViewportPadding,
} from "@/components/ui/dropdown-styles"
import { AnimatedDropdownContent } from "@/components/ui/animated-dropdown-content"
import { usePortalAccount } from "../providers/account-context"

export function AccountMenu({ onSignOut }: { onSignOut: () => void }) {
  const account = usePortalAccount()
  const [open, setOpen] = useState(false)
  const departmentId = useId()
  const department =
    account.role === "STAFF"
      ? account.department?.name.trim() || account.headOf?.name.trim()
      : null

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={`flex h-10 max-w-[180px] cursor-pointer items-center gap-2 rounded-full border-0 bg-[var(--portal-elevated,#f5f5f5)] py-1 pr-3 pl-1 text-xs font-medium text-[color:var(--portal-foreground,#1b1b1b)] transition-colors hover:bg-[var(--portal-hover,#ebedf1)] data-[state=open]:bg-[var(--portal-hover,#ebedf1)] max-[767px]:max-w-[150px] max-[420px]:gap-0 max-[420px]:pr-1 ${focusRing}`}
          aria-label="Account menu"
          aria-describedby={department ? departmentId : undefined}
        >
          <Avatar
            name={account.fullName}
            imageUrl={account.imageUrl}
            className="size-8 bg-[var(--portal-brand,#294a9b)] text-[10px] text-white"
          />
          <span className="min-w-0 flex-1 text-left max-[420px]:hidden">
            <span className="block truncate leading-4">
              {account.fullName?.trim() || "My account"}
            </span>
            {department && (
              <span
                id={departmentId}
                className="block truncate text-[10px] leading-3 font-normal text-muted-foreground"
              >
                {department}
              </span>
            )}
          </span>
          <ChevronDown
            size={14}
            className="shrink-0 text-[color:var(--portal-secondary-text,#555)] max-[420px]:hidden"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <AnimatedDropdownContent
        open={open}
        align="end"
        sideOffset={8}
        collisionPadding={topbarDropdownViewportPadding}
        className={`${dropdownMenuClass} ${topbarDropdownMaxWidthClass} text-xs`}
        style={{ width: accountDropdownWidth }}
      >
        <DropdownMenuLabel className="px-3 py-2 font-normal">
          <p className="break-words text-xs leading-5 font-semibold text-foreground">
            {account.fullName?.trim() || "My account"}
          </p>
          {department && (
            <p className="break-words text-[11px] leading-4 text-muted-foreground">
              {department}
            </p>
          )}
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
        <DropdownMenuItem
          className="min-h-[38px] cursor-pointer rounded-md px-3 text-xs text-[var(--portal-danger,#f35b61)] focus:bg-[var(--portal-danger-hover,#fff0f1)] focus:text-[var(--portal-danger,#f35b61)]"
          onSelect={onSignOut}
        >
          <LogOut aria-hidden="true" />
          Log out
        </DropdownMenuItem>
      </AnimatedDropdownContent>
    </DropdownMenu>
  )
}
