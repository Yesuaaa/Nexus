import { createServer, type Server } from "node:http"
import { purgeServiceLogs } from "./features/service-operation-logs/log-retention.js"
import { purgeProjectLogs } from "./features/project-management-logs/retention.js"
import { generateDueRecurringDrafts } from "./features/billing/recurring-invoices.js"
import { captureDueInvoiceReminders } from "./features/billing/invoice-delivery.js"
import { createApp } from "./app.js"
import { jwtKey } from "./features/auth/auth.jwt.js"
import { conversationRealtime } from "./features/request-conversations/request-conversations.realtime.js"
import {
  completeElapsedConversationMeetings,
  purgeExpiredConversationMessages,
} from "./features/request-conversations/request-conversations.service.js"
import { getPrisma } from "./lib/db.js"
import { createGracefulShutdown } from "./graceful-shutdown.js"
import { checkSchemaReadiness } from "./features/health/schema-readiness.js"
import { safeLog } from "./shared/safe-logger.js"

type DatabaseEnvironment = {
  NODE_ENV?: string
  DATABASE_URL?: string
  DIRECT_URL?: string
}

export function validateProductionDatabaseConfig(
  environment: DatabaseEnvironment = process.env,
) {
  if (environment.NODE_ENV !== "production") return

  const configuredUrl = environment.DATABASE_URL || environment.DIRECT_URL
  const databaseUrl = configuredUrl?.trim()
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL or DIRECT_URL must be configured in production",
    )
  }

  let parsed: URL
  try {
    parsed = new URL(databaseUrl)
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL")
  }

  const validProtocol =
    parsed.protocol === "postgres:" || parsed.protocol === "postgresql:"
  const configuredHost =
    parsed.hostname.length > 0 ||
    parsed.searchParams.getAll("host").some((host) => host.trim().length > 0)
  if (!validProtocol || !configuredHost) {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL")
  }
}

export function startApi(): {
  server: Server
  shutdown: (signal: NodeJS.Signals) => Promise<void>
} {
  validateProductionDatabaseConfig()
  jwtKey()

  const port = Number(process.env.PORT || 3001)
  const production = process.env.NODE_ENV === "production"
  let isShuttingDown = false
  const server = createServer(
    createApp({
      isShuttingDown: () => isShuttingDown,
      requireReadyDatabase: production,
    }),
  )
  const host = "0.0.0.0"
  server.listen(port, host, () =>
    safeLog("info", "api.started", { host, port }),
  )

  async function canRunMaintenance() {
    return (
      !isShuttingDown &&
      (!production || (await checkSchemaReadiness())) &&
      !isShuttingDown
    )
  }

  async function purgeExpiredMessages() {
    if (!(await canRunMaintenance())) return
    await purgeExpiredConversationMessages().catch((error: unknown) => {
      safeLog("error", "conversation.expired_message_purge_failed", {}, error)
    })
  }

  purgeExpiredMessages()
  let logsPurging = false
  const purgeLogs = () => {
    if (logsPurging) return
    logsPurging = true
    void canRunMaintenance()
      .then(async (ready) => {
        if (!ready) return
        await Promise.all([
          purgeServiceLogs().catch(() =>
            console.error("Unable to purge expired Service Operations logs"),
          ),
          purgeProjectLogs().catch(() =>
            console.error("Unable to purge expired Project Management logs"),
          ),
        ])
      })
      .finally(() => {
        logsPurging = false
      })
  }
  purgeLogs()
  const logPurgeTimer = setInterval(purgeLogs, 60 * 60 * 1000)
  logPurgeTimer.unref()
  const messagePurgeTimer = setInterval(purgeExpiredMessages, 60 * 60 * 1000)
  messagePurgeTimer.unref()
  let completingMeetings = false
  const completeMeetings = () => {
    if (completingMeetings) return
    completingMeetings = true
    void canRunMaintenance()
      .then(async (ready) => {
        if (ready) await completeElapsedConversationMeetings()
      })
      .catch(() =>
        console.error("Unable to complete elapsed conversation meetings"),
      )
      .finally(() => {
        completingMeetings = false
      })
  }
  completeMeetings()
  const meetingCompletionTimer = setInterval(completeMeetings, 15_000)
  meetingCompletionTimer.unref()

  let reminderRun: Promise<void> | undefined
  function captureReminders() {
    if (isShuttingDown || reminderRun) return
    reminderRun = Promise.allSettled([
      captureDueInvoiceReminders(),
      generateDueRecurringDrafts(),
    ])
      .then((results) => {
        if (results.some((result) => result.status === "rejected"))
          throw new Error("Local billing jobs failed")
      })
      .catch(() => console.error("Unable to process local billing jobs"))
      .finally(() => {
        reminderRun = undefined
      })
  }
  const reminderTimer = setInterval(captureReminders, 60 * 1000)
  reminderTimer.unref()
  captureReminders()

  const onSigterm = () => {
    void shutdown("SIGTERM")
  }
  const onSigint = () => {
    void shutdown("SIGINT")
  }

  const shutdown = createGracefulShutdown({
    server,
    onStart: () => {
      isShuttingDown = true
      clearInterval(messagePurgeTimer)
      clearInterval(logPurgeTimer)
      clearInterval(reminderTimer)
      clearInterval(meetingCompletionTimer)
    },
    cleanupResources: async () => {
      const results = await Promise.allSettled([
        Promise.resolve().then(() => conversationRealtime.shutdown?.()),
        Promise.resolve().then(async () => {
          await reminderRun
          await getPrisma()?.$disconnect()
        }),
      ])
      if (results.some((result) => result.status === "rejected")) {
        throw new Error("API resource cleanup failed")
      }
    },
    setExitCode: (code) => {
      process.exitCode = code
    },
    forceExit: (code) => process.exit(code),
    onComplete: () => {
      process.off("SIGTERM", onSigterm)
      process.off("SIGINT", onSigint)
    },
  })

  process.on("SIGTERM", onSigterm)
  process.on("SIGINT", onSigint)

  return { server, shutdown }
}
