"use client"
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
  type ReactNode,
} from "react"
import {
  defaultPreferences,
  getSettings,
  saveAppearance,
  type Appearance,
  type Preferences,
} from "../api/settings-api"
import {
  readCachedAppearance,
  writeCachedAppearance,
} from "../model/appearance-storage"
import {
  readCachedPreferences,
  writeCachedPreferences,
} from "../model/preferences-cache"
import { combineAbortSignals } from "@/lib/abort-signals"

function sessionPreferencesStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage
  } catch {
    return null
  }
}

function createDateFormatters(preferences: Preferences) {
  return {
    date: new Intl.DateTimeFormat("en-US", {
      timeZone: preferences.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }),
    time: new Intl.DateTimeFormat("en-US", {
      timeZone: preferences.timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: preferences.timeFormat === "12h",
    }),
  }
}

const PreferencesContext = createContext<{
  preferences: Preferences
  update: (value: Preferences) => void
  formatters: ReturnType<typeof createDateFormatters>
  initialized: boolean
  appearance: Appearance
  savingAppearance: boolean
  updateAppearance: (value: Appearance) => Promise<void>
}>({
  preferences: defaultPreferences,
  update: () => {},
  formatters: createDateFormatters(defaultPreferences),
  initialized: true,
  appearance: "light",
  savingAppearance: false,
  updateAppearance: async () => {},
})
/**
 * Renders immediately with the last-known (or default) preferences for this
 * account and applies the server copy once `/api/auth/settings` answers;
 * `initialized` reports whether that request has settled.
 */
export function PreferencesProvider({
  accountId,
  children,
}: {
  accountId: string
  children: ReactNode
}) {
  const [lastKnown] = useState(() =>
    readCachedPreferences(sessionPreferencesStorage(), accountId),
  )
  const [preferences, setPreferences] = useState<Preferences>(
    () => lastKnown?.preferences ?? defaultPreferences,
  )
  const [initialized, setInitialized] = useState(false)
  const [appearance, setAppearance] = useState<Appearance>(
    () => lastKnown?.appearance ?? readCachedAppearance() ?? "light",
  )
  const [savingAppearance, setSavingAppearance] = useState(false)
  const appearanceInFlight = useRef(false)
  const version = useRef(0)

  async function updateAppearance(value: Appearance) {
    if (!initialized || appearanceInFlight.current || value === appearance)
      return
    const previous = appearance
    appearanceInFlight.current = true
    setSavingAppearance(true)
    setAppearance(value)
    writeCachedAppearance(value)
    try {
      await saveAppearance(value)
    } catch (error) {
      setAppearance(previous)
      writeCachedAppearance(previous)
      throw error
    } finally {
      appearanceInFlight.current = false
      setSavingAppearance(false)
    }
  }
  const update = useCallback((value: Preferences) => {
    version.current += 1
    setPreferences(value)
  }, [])
  const formatters = useMemo(
    () => createDateFormatters(preferences),
    [preferences],
  )
  useEffect(() => {
    const controller = new AbortController()
    const initialVersion = version.current
    const request = combineAbortSignals([
      controller.signal,
      AbortSignal.timeout(10_000),
    ])
    getSettings(request.signal)
      .then((data) => {
        if (
          !controller.signal.aborted &&
          initialVersion === version.current &&
          data.preferences
        )
          setPreferences(data.preferences)
        if (!controller.signal.aborted) {
          const resolved: Appearance =
            data.preferences?.appearance === "dark" ? "dark" : "light"
          setAppearance(resolved)
          writeCachedAppearance(resolved)
        }
      })
      .catch(() => {})
      .finally(() => {
        request.dispose()
        if (!controller.signal.aborted) setInitialized(true)
      })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (initialized)
      writeCachedPreferences(sessionPreferencesStorage(), accountId, {
        preferences,
        appearance,
      })
  }, [accountId, initialized, preferences, appearance])
  return (
    <PreferencesContext
      value={{
        preferences,
        update,
        formatters,
        initialized,
        appearance,
        savingAppearance,
        updateAppearance,
      }}
    >
      {children}
    </PreferencesContext>
  )
}
export const usePreferences = () => useContext(PreferencesContext)
// One unreadable date must not take the whole page down.
const isValidDate = (value: Date | string) =>
  Number.isFinite(new Date(value).getTime())

export function useDatePreferences() {
  const { preferences, formatters, initialized } = usePreferences()
  const date = (value: Date | string) => {
    if (!isValidDate(value)) return "—"
    const parts = formatters.date.formatToParts(new Date(value))
    const part = (type: string) =>
      parts.find((item) => item.type === type)?.value || ""
    const y = part("year"),
      m = part("month"),
      d = part("day")
    return preferences.dateFormat === "YYYY-MM-DD"
      ? y + "-" + m + "-" + d
      : preferences.dateFormat === "DD/MM/YYYY"
        ? d + "/" + m + "/" + y
        : m + "/" + d + "/" + y
  }
  const dateOnly = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    if (!match) return value
    const [, year, month, day] = match
    const parsed = new Date(`${value}T00:00:00.000Z`)
    if (
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    )
      return value
    return preferences.dateFormat === "YYYY-MM-DD"
      ? value
      : preferences.dateFormat === "DD/MM/YYYY"
        ? `${day}/${month}/${year}`
        : `${month}/${day}/${year}`
  }
  const time = (value: Date | string) =>
    isValidDate(value) ? formatters.time.format(new Date(value)) : "—"
  return {
    preferencesLoaded: initialized,
    timeZone: preferences.timeZone,
    formatDate: date,
    formatDateOnly: dateOnly,
    formatTime: time,
    formatDateTime: (value: Date | string) =>
      isValidDate(value) ? date(value) + ", " + time(value) : "—",
  }
}
