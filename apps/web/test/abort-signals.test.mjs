import assert from "node:assert/strict"
import { getEventListeners } from "node:events"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { combineAbortSignals } from "../src/lib/abort-signals.ts"

const sourceRoot = fileURLToPath(new URL("../src/", import.meta.url))

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : []
  })
}

test("browser code reaches AbortSignal.any only through the helper", () => {
  const offenders = sourceFiles(sourceRoot)
    .map((path) => relative(sourceRoot, path).replaceAll("\\", "/"))
    .filter((path) => path !== "lib/abort-signals.ts")
    .filter((path) =>
      /AbortSignal\s*\.\s*any\b/.test(
        readFileSync(join(sourceRoot, path), "utf8"),
      ),
    )
  assert.deepEqual(offenders, [])
})

// Simulates Safari < 17.4, Firefox < 124 and Chrome < 116, where
// AbortSignal.any is missing and Next.js ships no polyfill.
async function withoutNativeAny(run) {
  const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, "any")
  Object.defineProperty(AbortSignal, "any", {
    configurable: true,
    writable: true,
    value: undefined,
  })
  try {
    return await run()
  } finally {
    if (descriptor) Object.defineProperty(AbortSignal, "any", descriptor)
    else delete AbortSignal.any
  }
}

test("uses the native AbortSignal.any when the browser provides it", () => {
  const native = AbortSignal.any
  let received
  AbortSignal.any = (signals) => {
    received = signals
    return native.call(AbortSignal, signals)
  }
  try {
    const first = new AbortController()
    const second = new AbortController()
    const combined = combineAbortSignals([first.signal, second.signal])
    assert.deepEqual(received, [first.signal, second.signal])
    assert.equal(combined.signal.aborted, false)
    second.abort(new Error("second"))
    assert.equal(combined.signal.aborted, true)
    assert.equal(combined.signal.reason.message, "second")
    assert.doesNotThrow(() => combined.dispose())
  } finally {
    AbortSignal.any = native
  }
})

test("falls back to abort listeners when AbortSignal.any is missing", async () => {
  await withoutNativeAny(() => {
    assert.equal(typeof AbortSignal.any, "undefined")
    const first = new AbortController()
    const second = new AbortController()
    const combined = combineAbortSignals([first.signal, second.signal])
    assert.equal(combined.signal.aborted, false)
    assert.equal(getEventListeners(first.signal, "abort").length, 1)
    assert.equal(getEventListeners(second.signal, "abort").length, 1)

    const reason = new Error("navigated away")
    first.abort(reason)
    assert.equal(combined.signal.aborted, true)
    assert.equal(combined.signal.reason, reason)
    // The first abort detaches the fallback from every source.
    assert.equal(getEventListeners(first.signal, "abort").length, 0)
    assert.equal(getEventListeners(second.signal, "abort").length, 0)
    second.abort(new Error("late"))
    assert.equal(combined.signal.reason, reason)
  })
})

test("fallback dispose removes listeners once the work settles", async () => {
  await withoutNativeAny(() => {
    const lifetime = new AbortController()
    const timeout = new AbortController()
    const combined = combineAbortSignals([lifetime.signal, timeout.signal])
    combined.dispose()
    combined.dispose()
    assert.equal(getEventListeners(lifetime.signal, "abort").length, 0)
    assert.equal(getEventListeners(timeout.signal, "abort").length, 0)
    lifetime.abort()
    assert.equal(combined.signal.aborted, false)
  })
})

test("fallback is aborted at once when a source already aborted", async () => {
  await withoutNativeAny(() => {
    const live = new AbortController()
    const reason = new Error("already gone")
    const combined = combineAbortSignals([
      live.signal,
      AbortSignal.abort(reason),
    ])
    assert.equal(combined.signal.aborted, true)
    assert.equal(combined.signal.reason, reason)
    assert.equal(getEventListeners(live.signal, "abort").length, 0)
  })
})

test("fallback follows a timeout signal", async () => {
  await withoutNativeAny(async () => {
    const lifetime = new AbortController()
    const combined = combineAbortSignals([
      lifetime.signal,
      AbortSignal.timeout(5),
    ])
    // Node unrefs AbortSignal.timeout timers; keep the loop alive meanwhile.
    const keepAlive = setInterval(() => {}, 1_000)
    try {
      await new Promise((resolve) =>
        combined.signal.addEventListener("abort", resolve, { once: true }),
      )
    } finally {
      clearInterval(keepAlive)
    }
    assert.equal(combined.signal.reason.name, "TimeoutError")
    assert.equal(getEventListeners(lifetime.signal, "abort").length, 0)
  })
})
