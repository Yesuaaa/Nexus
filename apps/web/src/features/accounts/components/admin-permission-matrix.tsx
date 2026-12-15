import { useState, type ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "motion/react"
import { Switch } from "@/components/ui/switch"
import { TABLE_EASE_OUT, TABLE_EXPAND_MS } from "@/components/ui/table-motion"
import type { AdminAccessPage, PageAccessAction } from "../api/accounts-api"

const actions = ["read", "create", "edit", "delete"] as const
const labels = {
  read: "Read",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
}

function PermissionPageRow({
  label,
  controls,
}: {
  label: string
  controls: ReactNode[]
}) {
  const present = useIsPresent()
  const reduced = useReducedMotion()
  function reveal(content: ReactNode, className: string) {
    return (
      <motion.div
        className="overflow-hidden"
        initial={reduced ? false : { height: 0, opacity: 0 }}
        animate={{ height: "auto", opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        transition={{
          duration: reduced ? 0 : TABLE_EXPAND_MS / 1000,
          ease: TABLE_EASE_OUT,
        }}
      >
        <div className={className}>{content}</div>
      </motion.div>
    )
  }
  return (
    <tr
      className="border-t border-border"
      aria-hidden={!present}
      inert={!present}
    >
      <th scope="row" className="text-left font-normal">
        {reveal(label, "py-3 pr-3 pl-9")}
      </th>
      {actions.map((action, index) => (
        <td key={action} className="text-center">
          {reveal(controls[index], "px-2 py-2")}
        </td>
      ))}
    </tr>
  )
}

export function AdminPermissionMatrix({
  pages,
  access,
  disabled,
  onChange,
}: {
  pages: AdminAccessPage[]
  access: string[]
  disabled: boolean
  onChange: (access: string[]) => void
}) {
  const [collapsed, setCollapsed] = useState<string[]>([])
  const groups = [...new Set(pages.map(({ group }) => group))]
  const selected = new Set(access)

  function toggle(
    rows: AdminAccessPage[],
    action: PageAccessAction,
    enabled: boolean,
  ) {
    const next = new Set(selected)
    for (const page of rows) {
      if (!page.actions.includes(action)) continue
      if (enabled) {
        next.add(`${page.id}:read`)
        next.add(`${page.id}:${action}`)
      } else {
        for (const key of action === "read" ? page.actions : [action])
          next.delete(`${page.id}:${key}`)
      }
    }
    onChange([...next].sort())
  }

  function control(
    rows: AdminAccessPage[],
    action: PageAccessAction,
    label: string,
  ) {
    const eligible = rows.filter((page) => page.actions.includes(action))
    if (!eligible.length)
      return (
        <span aria-label="Unavailable" className="text-muted-foreground">
          &mdash;
        </span>
      )
    const enabledCount = eligible.filter((page) =>
      selected.has(`${page.id}:${action}`),
    ).length
    const mixed = enabledCount > 0 && enabledCount < eligible.length
    return (
      <Switch
        aria-label={`${labels[action]} ${label}`}
        checked={enabledCount === eligible.length}
        mixed={mixed}
        disabled={disabled}
        onChange={(event) =>
          toggle(eligible, action, event.currentTarget.checked)
        }
      />
    )
  }

  return (
    <div className="grid gap-3">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[420px] table-fixed text-xs">
          <caption className="sr-only">Module and page permissions</caption>
          <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th
                scope="col"
                className="w-[48%] px-3 py-3 text-left font-semibold"
              >
                Module and page
              </th>
              {actions.map((action) => (
                <th
                  key={action}
                  scope="col"
                  className="px-1 py-3 font-semibold"
                >
                  {labels[action]}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((group) => {
            const rows = pages.filter((page) => page.group === group)
            return (
              <tbody key={group}>
                <tr className="border-t border-border bg-[var(--portal-hover,#f1f4f8)]">
                  <th scope="rowgroup" className="text-left">
                    <button
                      type="button"
                      aria-expanded={!collapsed.includes(group)}
                      className="flex w-full items-center gap-1.5 px-3 py-2.5 text-left font-semibold focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                      onClick={() =>
                        setCollapsed((current) =>
                          current.includes(group)
                            ? current.filter((name) => name !== group)
                            : [...current, group],
                        )
                      }
                    >
                      <ChevronRight
                        aria-hidden="true"
                        className={
                          collapsed.includes(group)
                            ? "size-4"
                            : "size-4 rotate-90"
                        }
                      />
                      {group}
                      <span className="font-normal text-muted-foreground">
                        {rows.length} {rows.length === 1 ? "page" : "pages"}
                      </span>
                    </button>
                  </th>
                  {actions.map((action) => (
                    <td key={action} className="px-2 text-center">
                      {control(rows, action, `${group} module`)}
                    </td>
                  ))}
                </tr>
                <AnimatePresence initial={false}>
                  {!collapsed.includes(group) &&
                    rows.map((page) => (
                      <PermissionPageRow
                        key={page.id}
                        label={page.label}
                        controls={actions.map((action) =>
                          control([page], action, page.label),
                        )}
                      />
                    ))}
                </AnimatePresence>
              </tbody>
            )
          })}
        </table>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-[10px] text-muted-foreground">
        <span>
          <span className="mr-1 inline-block h-2 w-4 rounded-full bg-[var(--portal-brand,#203f8c)]" />
          Allowed
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-4 rounded-full bg-[#617bc4]" />
          Some pages
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-4 rounded-full bg-[var(--portal-control-track,#cbd5e3)]" />
          Not allowed
        </span>
        <span>— &nbsp;Not available for this page</span>
      </div>
    </div>
  )
}
