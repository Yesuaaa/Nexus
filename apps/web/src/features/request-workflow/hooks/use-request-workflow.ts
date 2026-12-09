"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { sileo } from "@/lib/toast"
import { ApiError } from "@/features/auth/api/auth-api"
import {
  getWorkflow,
  performWorkflowAction,
  uploadWorkflowFile,
} from "../api/workflow-api"
import type { Workflow, WorkflowAction } from "../model/workflow"
import { errorMessage } from "@/lib/error-message"
import { watchVisibleRefresh } from "@/lib/visible-refresh"

export function useRequestWorkflow(
  requestId: string | null,
  { live = true }: { live?: boolean } = {},
) {
  const [workflow, setWorkflow] = useState<Workflow | null>(null)
  const [error, setError] = useState("")
  const reportedLoadError = useRef("")
  function reportLoadError(message: string) {
    if (reportedLoadError.current !== message)
      sileo.error({ title: "Couldn't load workflow", description: message })
    reportedLoadError.current = message
  }
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const refreshFlight = useRef<{
    requestId: string
    signal?: AbortSignal
    queued: boolean
    promise: Promise<void>
  } | null>(null)
  const flight = useRef(false)
  const alive = useRef(true)
  const revoked = useRef(false)
  const current = useRef<Workflow | null>(null)
  const pending = useRef<{
    fingerprint: string
    actionId: string
    expectedVersion: number
  } | null>(null)
  const upload = useRef<{ file: File; id: string } | null>(null)

  const revoke = useCallback(
    (message = "You no longer have access to this request workspace.") => {
      revoked.current = true
      current.current = null
      setWorkflow(null)
      setLoading(false)
      setError(message)
    },
    [],
  )

  const refresh = useCallback(
    (signal?: AbortSignal): Promise<void> => {
      if (!requestId) {
        if (alive.current) setLoading(false)
        return Promise.resolve()
      }
      if (revoked.current || !alive.current || signal?.aborted)
        return Promise.resolve()
      const existing = refreshFlight.current
      if (existing?.requestId === requestId && !existing.signal?.aborted) {
        existing.queued = true
        return existing.promise
      }
      const task = {
        requestId,
        signal,
        queued: false,
        promise: Promise.resolve(),
      }
      refreshFlight.current = task
      const load = async () => {
        do {
          task.queued = false
          try {
            const result = await getWorkflow(requestId, signal)
            if (
              !alive.current ||
              revoked.current ||
              signal?.aborted ||
              refreshFlight.current !== task
            )
              return
            if (!current.current || result.version >= current.current.version) {
              current.current = result
              setWorkflow(result)
            }
            setError("")
            reportedLoadError.current = ""
          } catch (reason) {
            if (
              !alive.current ||
              revoked.current ||
              signal?.aborted ||
              refreshFlight.current !== task
            )
              return
            if (
              reason instanceof ApiError &&
              [401, 403, 404].includes(reason.status)
            ) {
              reportLoadError(reason.message)
              revoke(reason.message)
              return
            }
            const message = errorMessage(
              reason,
              "Couldn't load the request workflow.",
            )
            setError(message)
            reportLoadError(message)
          } finally {
            if (
              alive.current &&
              !signal?.aborted &&
              refreshFlight.current === task
            )
              setLoading(false)
          }
        } while (
          task.queued &&
          alive.current &&
          !revoked.current &&
          refreshFlight.current === task &&
          !signal?.aborted
        )
      }
      task.promise = load().finally(() => {
        if (refreshFlight.current === task) refreshFlight.current = null
      })
      return task.promise
    },
    [requestId, revoke],
  )

  useEffect(() => {
    alive.current = true
    revoked.current = false
    current.current = null
    pending.current = null
    upload.current = null
    const controller = new AbortController()
    const initial = setTimeout(() => {
      setWorkflow(null)
      setError("")
      setLoading(Boolean(requestId))
      void refresh(controller.signal)
    }, 0)
    return () => {
      alive.current = false
      controller.abort()
      if (refreshFlight.current?.requestId === requestId)
        refreshFlight.current = null
      clearTimeout(initial)
    }
  }, [refresh, requestId])

  useEffect(() => {
    if (!requestId) return
    const controller = new AbortController()
    const stopRefresh = watchVisibleRefresh(
      () => {
        // Historical snapshots only retry on focus or reconnect if not loaded yet.
        if (live || current.current?.request.id !== requestId)
          void refresh(controller.signal)
      },
      { poll: live, intervalMs: 15_000 },
    )
    return () => {
      controller.abort()
      stopRefresh()
    }
  }, [live, refresh, requestId])

  async function act(action: WorkflowAction) {
    if (
      flight.current ||
      revoked.current ||
      !requestId ||
      current.current?.request.id !== requestId
    )
      return false
    const fingerprint = JSON.stringify(action)
    if (pending.current?.fingerprint !== fingerprint)
      pending.current = {
        fingerprint,
        actionId: crypto.randomUUID(),
        expectedVersion: current.current.version,
      }
    flight.current = true
    setBusy(true)
    setError("")
    try {
      const result = await performWorkflowAction(requestId, {
        ...action,
        actionId: pending.current.actionId,
        expectedVersion: pending.current.expectedVersion,
      })
      if (
        !alive.current ||
        revoked.current ||
        current.current?.request.id !== requestId
      )
        return false
      if (result.version >= current.current.version) {
        current.current = result
        setWorkflow(result)
      }
      pending.current = null
      sileo.success({ title: "Request updated" })
      return true
    } catch (reason) {
      if (
        !alive.current ||
        revoked.current ||
        current.current?.request.id !== requestId
      )
        return false
      const message = errorMessage(reason, "Couldn't update this request.")
      setError(message)
      sileo.error({ title: "Action not completed", description: message })
      if (reason instanceof ApiError && [401, 403, 404].includes(reason.status))
        revoke(message)
      if (reason instanceof ApiError && reason.status === 409) {
        pending.current = null
        await refresh()
        setError(message)
      }
      return false
    } finally {
      flight.current = false
      if (alive.current) setBusy(false)
    }
  }

  async function attach(file: File, contextual = false) {
    if (
      flight.current ||
      revoked.current ||
      !requestId ||
      current.current?.request.id !== requestId
    )
      return null
    if (upload.current?.file !== file)
      upload.current = { file, id: crypto.randomUUID() }
    flight.current = true
    setBusy(true)
    try {
      const result = await uploadWorkflowFile(
        requestId,
        file,
        upload.current.id,
        contextual,
      )
      if (
        !alive.current ||
        revoked.current ||
        current.current?.request.id !== requestId
      )
        return result
      upload.current = null
      await refresh()
      sileo.success({ title: "File attached", description: file.name })
      return result
    } catch (reason) {
      if (
        !alive.current ||
        revoked.current ||
        current.current?.request.id !== requestId
      )
        return null
      const message = errorMessage(reason, "Couldn't upload this file.")
      setError(message)
      if (reason instanceof ApiError && [401, 403, 404].includes(reason.status))
        revoke(message)
      sileo.error({ title: "Upload not completed", description: message })
      return null
    } finally {
      flight.current = false
      if (alive.current) setBusy(false)
    }
  }

  return { workflow, loading, error, busy, act, attach, refresh, revoke }
}

export type WorkflowControls = ReturnType<typeof useRequestWorkflow>
