/**
 * The nonce our production security policy asks for on added style tags. It is
 * read from the page's own scripts because it belongs to the document: a nonce
 * sent with a later client-side navigation would not match.
 */
export function styleNonce(): string | undefined {
  if (typeof document === "undefined") return undefined
  return (
    document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce ||
    undefined
  )
}

// The scroll lock inside Radix dialogs and menus adds its own style tag, and
// this global is where it looks for the nonce.
if (typeof document !== "undefined")
  Object.assign(globalThis, { __webpack_nonce__: styleNonce() })
