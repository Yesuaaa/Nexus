type AbortSignalAny = (signals: AbortSignal[]) => AbortSignal

export type CombinedAbortSignal = {
  /** Aborts as soon as any source signal aborts, with that signal's reason. */
  signal: AbortSignal
  /**
   * Detaches the fallback listeners from the source signals. Call it once the
   * guarded work settles so long-lived sources do not retain the combined
   * controller. Safe to call more than once.
   */
  dispose: () => void
}

const noop = () => {}

/**
 * Combines abort signals like `AbortSignal.any`, which Safari < 17.4,
 * Firefox < 124 and Chrome < 116 lack and Next.js does not polyfill. The
 * native implementation is used when present; otherwise abort listeners are
 * attached to every source and removed again on the first abort or `dispose`.
 */
export function combineAbortSignals(
  signals: readonly AbortSignal[],
): CombinedAbortSignal {
  const nativeAny = (AbortSignal as { any?: AbortSignalAny }).any
  if (typeof nativeAny === "function")
    return { signal: nativeAny.call(AbortSignal, [...signals]), dispose: noop }

  const controller = new AbortController()
  const alreadyAborted = signals.find((source) => source.aborted)
  if (alreadyAborted) {
    controller.abort(alreadyAborted.reason)
    return { signal: controller.signal, dispose: noop }
  }

  const listeners: Array<{ source: AbortSignal; onAbort: () => void }> = []
  const dispose = () => {
    for (const { source, onAbort } of listeners.splice(0))
      source.removeEventListener("abort", onAbort)
  }
  for (const source of signals) {
    const onAbort = () => {
      dispose()
      controller.abort(source.reason)
    }
    source.addEventListener("abort", onAbort)
    listeners.push({ source, onAbort })
  }
  return { signal: controller.signal, dispose }
}
