"use client"

import { FormInput } from "@/components/ui/form-input"

import { Button } from "@/components/ui/button"
import type { ProjectWorkPlan } from "../api/project-workspace-api"

export function emptyPlan(): ProjectWorkPlan {
  return { phases: [{ id: crypto.randomUUID(), title: "Planning", tasks: [] }] }
}

export function PlanEditor({
  plan,
  onChange,
  disabled = false,
}: {
  plan: ProjectWorkPlan
  onChange: (plan: ProjectWorkPlan) => void
  disabled?: boolean
}) {
  return (
    <fieldset disabled={disabled} className="m-0 space-y-4 border-0 p-0">
      <legend className="sr-only">Edit phases and tasks</legend>
      {plan.phases.map((phase, index) => (
        <section
          key={phase.id}
          className="rounded-lg border border-[color:var(--portal-border,#dfe4ec)] p-4"
        >
          <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <FormInput
              aria-label={`Phase ${index + 1} name`}
              maxLength={120}
              value={phase.title}
              onChange={(event) =>
                onChange({
                  phases: plan.phases.map((item) =>
                    item.id === phase.id
                      ? { ...item, title: event.target.value }
                      : item,
                  ),
                })
              }
            />
            <span aria-hidden="true" className="hidden sm:block" />
            <Button
              variant="outline"
              className="justify-self-start border-[color:var(--portal-danger-border,#d64557)] text-xs text-[color:var(--portal-danger,#b3343b)] hover:bg-[var(--portal-danger-hover,#fff0f1)] hover:text-[color:var(--portal-danger,#9f2638)] focus-visible:ring-[color:var(--portal-danger-border,#b3343b)] sm:justify-self-end"
              disabled={plan.phases.length === 1}
              onClick={() =>
                onChange({
                  phases: plan.phases.filter((item) => item.id !== phase.id),
                })
              }
            >
              Remove phase
            </Button>
          </div>
          {phase.tasks.map((task) => (
            <div key={task.id} className="mt-3 flex flex-wrap gap-2">
              <FormInput
                aria-label="Task name"
                maxLength={180}
                value={task.title}
                className="flex-1"
                placeholder="Task name"
                onChange={(event) =>
                  onChange({
                    phases: plan.phases.map((item) =>
                      item.id === phase.id
                        ? {
                            ...item,
                            tasks: item.tasks.map((row) =>
                              row.id === task.id
                                ? { ...row, title: event.target.value }
                                : row,
                            ),
                          }
                        : item,
                    ),
                  })
                }
              />
              <FormInput
                aria-label="Suggested task role"
                maxLength={80}
                value={task.role}
                className="flex-1"
                placeholder="Suggested role"
                onChange={(event) =>
                  onChange({
                    phases: plan.phases.map((item) =>
                      item.id === phase.id
                        ? {
                            ...item,
                            tasks: item.tasks.map((row) =>
                              row.id === task.id
                                ? { ...row, role: event.target.value }
                                : row,
                            ),
                          }
                        : item,
                    ),
                  })
                }
              />
              <Button
                variant="outline"
                className="border-[color:var(--portal-danger-border,#d64557)] text-xs text-[color:var(--portal-danger,#b3343b)] hover:bg-[var(--portal-danger-hover,#fff0f1)] hover:text-[color:var(--portal-danger,#9f2638)] focus-visible:ring-[color:var(--portal-danger-border,#b3343b)]"
                onClick={() =>
                  onChange({
                    phases: plan.phases.map((item) =>
                      item.id === phase.id
                        ? {
                            ...item,
                            tasks: item.tasks.filter(
                              (row) => row.id !== task.id,
                            ),
                          }
                        : item,
                    ),
                  })
                }
              >
                Remove task
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            className="mt-3 text-xs"
            disabled={phase.tasks.length >= 50}
            onClick={() =>
              onChange({
                phases: plan.phases.map((item) =>
                  item.id === phase.id
                    ? {
                        ...item,
                        tasks: [
                          ...item.tasks,
                          {
                            id: crypto.randomUUID(),
                            title: "",
                            role: "Project team",
                            status: "NOT_STARTED",
                          },
                        ],
                      }
                    : item,
                ),
              })
            }
          >
            + Add task
          </Button>
        </section>
      ))}
      <Button
        variant="outline"
        className="text-xs"
        disabled={plan.phases.length >= 20}
        onClick={() =>
          onChange({
            phases: [
              ...plan.phases,
              { id: crypto.randomUUID(), title: "", tasks: [] },
            ],
          })
        }
      >
        + Add phase
      </Button>
    </fieldset>
  )
}
