import assert from "node:assert/strict"
import { PrismaPg } from "@prisma/adapter-pg"

type Phase = "dispatch" | "completion" | "arrival" | "writer-settled"
type Operation = "rows" | "count" | "writer" | "commit" | "rollback"

export type Pg060PublicEvent = {
  ordinal: number
  phase: Phase
  operation: Operation
  transaction: number
  sql?: string
}

export function observePg060PublicBatch() {
  const originalConnect = PrismaPg.prototype.connect
  let transaction = 0
  let armed:
    | {
        events: Pg060PublicEvent[]
        identities: unknown[][]
        interleave: () => Promise<void>
      }
    | undefined
  PrismaPg.prototype.connect = async function () {
    const adapter = await originalConnect.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const number = ++transaction
      const query = tx.queryRaw.bind(tx)
      const execute = tx.executeRaw.bind(tx)
      const lane = armed
      const identity = () =>
        query({
          sql: "SELECT pg_backend_pid(),current_setting('transaction_isolation'),pg_current_xact_id()::text,pg_current_snapshot()::text",
          args: [],
          argTypes: [],
        })
      function event(phase: Phase, operation: Operation, sql?: string) {
        if (!lane) return
        lane.events.push({
          ordinal: lane.events.length + 1,
          phase,
          operation,
          transaction: number,
          sql,
        })
      }

      tx.queryRaw = async (input) => {
        if (!lane) return query(input)
        const sql = input.sql.replace(/\s+/g, " ")
        const service = /\bFROM\s+(?:"public"\.)?"Service"(?=\s|\))/i.test(sql)
        if (!service) return query(input)
        const operation =
          /\bCOUNT\s*\(/i.test(sql) && !/ORDER BY[^)]*LIMIT/i.test(sql)
            ? "count"
            : /ORDER BY/i.test(sql) && /LIMIT/i.test(sql)
              ? "rows"
              : undefined
        if (!operation) return query(input)
        assert.equal(
          lane.events.some((value) => value.operation === operation),
          false,
        )
        if (operation === "count") {
          assert.ok(
            lane.events.some(
              (value) =>
                value.operation === "rows" && value.phase === "completion",
            ),
          )
          assert.equal(lane.identities.length, 1)
          event("arrival", operation, sql)
          const started = performance.now()
          await lane.interleave()
          assert.ok(
            performance.now() - started <= 2000,
            "Count hold exceeded its budget",
          )
          event("writer-settled", "writer")
        }
        event("dispatch", operation, sql)
        const result = await query(input)
        event("completion", operation)
        const sampled = await identity()
        assert.equal(sampled.rows.length, 1)
        lane.identities.push(sampled.rows[0])
        return result
      }
      tx.executeRaw = async (input) => {
        const sql = input.sql.trim().toUpperCase()
        if (sql !== "COMMIT" && sql !== "ROLLBACK") return execute(input)
        const operation = sql === "COMMIT" ? "commit" : "rollback"
        event("dispatch", operation, sql)
        const result = await execute(input)
        event("completion", operation)
        return result
      }
      return tx
    }
    return adapter
  }
  return {
    arm(interleave: () => Promise<void>) {
      assert.equal(armed, undefined)
      const lane = {
        events: [] as Pg060PublicEvent[],
        identities: [] as unknown[][],
        interleave,
      }
      armed = lane
      return lane
    },
    disarm() {
      armed = undefined
    },
    restore() {
      armed = undefined
      PrismaPg.prototype.connect = originalConnect
    },
  }
}
