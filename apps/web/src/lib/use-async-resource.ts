"use client"

import { useCallback, useEffect, useEffectEvent, useState } from "react"
import { ApiError } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useDataChangeRefresh } from "@/lib/data-change"

/** Values that can key a resource; compared by value, not identity. */
export type ResourceKey = string | number | boolean | null | undefined

type Settled<T> = {
  key: string
  data: T | undefined
  /** The `deps` that `data` was loaded for. */
  dataKey: string
  error: string
  passing: boolean
}

/**
 * Loads a value once per `deps` (and on `retry`), with abort-on-change,
 * a stale-response guard, and a user-facing error message.
 *
 *   const { data, error, loading, retry } = useAsyncResource(
 *     (signal) => getEmployee(employeeId, signal),
 *     [employeeId],
 *     { fallbackError: "Couldn't load this employee." },
 *   )
 *
 * `load` always runs with the latest props, so it doesn't belong in `deps`;
 * list only the primitive values that should trigger a new request.
 * `data` keeps the last successful value while a new request is loading.
 * `stale` is true when a reload failed for a passing reason (no connection or a
 * server error) and `data` is still the last good value for the same `deps`.
 */
export function useAsyncResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  deps: readonly ResourceKey[],
  {
    fallbackError = "Something went wrong. Try again.",
    enabled = true,
    initialData,
  }: {
    fallbackError?: string
    /** When false, nothing loads and `loading` is false. */
    enabled?: boolean
    initialData?: T
  } = {},
) {
  const [revision, setRevision] = useState(0)
  const depsKey = JSON.stringify(deps)
  const [settled, setSettled] = useState<Settled<T>>({
    key: "",
    data: initialData,
    dataKey: depsKey,
    error: "",
    passing: false,
  })
  const requestKey = JSON.stringify([deps, revision])
  const run = useEffectEvent((signal: AbortSignal) => load(signal))
  const fallback = useEffectEvent(() => fallbackError)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let active = true
    run(controller.signal).then(
      (data) => {
        if (active)
          setSettled({
            key: requestKey,
            data,
            dataKey: depsKey,
            error: "",
            passing: false,
          })
      },
      (reason: unknown) => {
        if (!active) return
        const message = errorMessage(reason, fallback())
        const passing = !(reason instanceof ApiError) || reason.status >= 500
        setSettled((current) => ({
          key: requestKey,
          data: current.data,
          // After a refusal, the old value never counts as good again.
          dataKey: passing ? current.dataKey : "",
          error: message,
          passing,
        }))
      },
    )
    return () => {
      active = false
      controller.abort()
    }
  }, [requestKey, depsKey, enabled])

  const retry = useCallback(() => setRevision((value) => value + 1), [])
  // Changes made elsewhere (e.g. Atlas) reload; `data` stays on screen.
  useDataChangeRefresh(retry, enabled)
  /** Replace or update the loaded value locally (e.g. after a save). */
  const setData = useCallback(
    (update: T | ((current: T | undefined) => T | undefined)) =>
      setSettled((current) => ({
        ...current,
        data:
          typeof update === "function"
            ? (update as (current: T | undefined) => T | undefined)(
                current.data,
              )
            : update,
      })),
    [],
  )

  const current = settled.key === requestKey
  return {
    data: settled.data,
    error: current ? settled.error : "",
    stale:
      current &&
      settled.passing &&
      settled.data !== undefined &&
      settled.dataKey === depsKey,
    loading: enabled && !current,
    retry,
    setData,
  }
}
