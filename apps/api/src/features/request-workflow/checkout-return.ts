import { randomUUID } from "node:crypto"
import type { Response } from "express"
import { HttpError } from "../../shared/http-error.js"

export type CheckoutReturnTarget = "web" | "mobile"

export function checkoutReturnTarget(value: unknown): CheckoutReturnTarget {
  if (value === undefined || value === "web") return "web"
  if (value === "mobile") return "mobile"
  throw new HttpError(400, "Choose web or mobile checkout return")
}

/** Return navigation is deliberately unauthenticated and never verifies a payment. */
export function sendCheckoutReturn(
  response: Response,
  target: CheckoutReturnTarget,
  appUrl: string,
  webUrl: string,
) {
  response.set("Cache-Control", "no-store")
  if (target === "web") return response.redirect(303, webUrl)
  const escape = (value: string) =>
    value.replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char]!,
    )
  const nonce = randomUUID()
  response.set(
    "Content-Security-Policy",
    `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
  )
  response.set("Referrer-Policy", "no-referrer")
  return response
    .type("html")
    .send(
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Return to Converyn</title><h1>Return to Converyn</h1><p>Open the app to check your payment status.</p><p><a href="${escape(appUrl)}">Open Converyn</a></p><p><a href="${escape(webUrl)}">Continue on the web</a></p><script nonce="${nonce}">window.location.replace(${JSON.stringify(appUrl).replace(/</g, "\\u003c")});</script></html>`,
    )
}
