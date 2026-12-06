"use client"

import * as React from "react"
import { ChevronDown, ChevronUp } from "lucide-react"

import { cn } from "@/lib/utils"
import { formControlClass } from "./form-control-styles"

const FormInput = React.forwardRef<
  HTMLInputElement,
  React.ComponentProps<"input">
>(({ className, type, ...props }, ref) => {
  const defaultHeight = !/(?:^|\s)(?:h-|min-h-)/.test(className ?? "")
    ? "[body[data-internal-controls=true]_&]:h-9"
    : ""
  const inputRef = React.useRef<HTMLInputElement | null>(null)
  const setRef = React.useCallback(
    (element: HTMLInputElement | null) => {
      inputRef.current = element
      if (typeof ref === "function") ref(element)
      else if (ref) ref.current = element
    },
    [ref],
  )
  if (type === "number" && props.step !== "any") {
    function step(direction: "up" | "down") {
      const input = inputRef.current
      if (!input || input.disabled || input.readOnly) return
      input.focus()
      const previous = input.value
      if (direction === "up") input.stepUp()
      else input.stepDown()
      if (input.value !== previous)
        input.dispatchEvent(new Event("input", { bubbles: true }))
    }
    return (
      <span className="relative inline-block w-full min-w-0 has-[input.w-24]:w-24">
        <input
          data-slot="form-input"
          type={type}
          className={cn(
            formControlClass,
            "h-10 pr-10 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
            defaultHeight,
            className,
          )}
          ref={setRef}
          {...props}
        />
        <span className="absolute inset-y-1 right-1 flex w-7 flex-col text-[color:var(--portal-foreground,#26395e)]">
          {(["up", "down"] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              disabled={props.disabled || props.readOnly}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                step(direction)
              }}
              className="flex min-h-0 flex-1 items-center justify-center bg-transparent hover:text-[color:var(--portal-brand,#203f8c)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {direction === "up" ? (
                <ChevronUp size={12} />
              ) : (
                <ChevronDown size={12} />
              )}
            </button>
          ))}
        </span>
      </span>
    )
  }
  return (
    <input
      data-slot="form-input"
      type={type}
      className={cn(formControlClass, "h-10", defaultHeight, className)}
      ref={setRef}
      {...props}
    />
  )
})
FormInput.displayName = "FormInput"

const FormTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => (
  <textarea
    data-slot="form-textarea"
    className={cn(formControlClass, "min-h-24 resize-y", className)}
    ref={ref}
    {...props}
  />
))
FormTextarea.displayName = "FormTextarea"

export { FormInput, FormTextarea }
