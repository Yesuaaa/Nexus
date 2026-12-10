import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import vm from "node:vm"
import { startPgliteApp } from "./support/pglite-app.ts"

// One fixture-independent contract from each QA phase, in collection order.
const caseIds = [
  "P1-052",
  "P2-022",
  "P3-001",
  "P4-001",
  "P5-001",
  "P6-001",
  "P7-006",
  "P8-001",
]

function findCase(items, prefix) {
  for (const item of items) {
    if (!item.item) {
      if (item.name.startsWith(prefix)) return item
    } else {
      const match = findCase(item.item, prefix)
      if (match) return match
    }
  }
  return null
}

function checkType(actual, type) {
  if (type === "object") return typeof actual === "object" && actual !== null
  if (type === "array") return Array.isArray(actual)
  if (type === "null") return actual === null
  return typeof actual === type
}

function createExpect(actual, message) {
  const buildChain = (negated) => {
    const verify = (ok, detail) => {
      const pass = negated ? !ok : ok
      const prefix = message ? `${message}: ` : ""
      assert.ok(pass, `${prefix}${negated ? "not " : ""}${detail}`)
    }
    const equalCheck = (expected) => {
      if (negated) {
        assert.notDeepEqual(actual, expected, message)
      } else {
        assert.deepEqual(actual, expected, message)
      }
    }
    const chain = {
      eql: equalCheck,
      equal: equalCheck,
      oneOf: (list) =>
        verify(
          list.includes(actual),
          `expected ${JSON.stringify(actual)} to be one of ${JSON.stringify(list)}`,
        ),
      match: (regex) =>
        verify(
          regex.test(String(actual)),
          `expected ${JSON.stringify(actual)} to match ${regex}`,
        ),
      an: (type) =>
        verify(
          checkType(actual, type),
          `expected ${JSON.stringify(actual)} to be a ${type}`,
        ),
      a: (type) =>
        verify(
          checkType(actual, type),
          `expected ${JSON.stringify(actual)} to be a ${type}`,
        ),
      greaterThan: (n) =>
        verify(
          typeof actual === "number" && actual > n,
          `expected ${actual} to be > ${n}`,
        ),
    }
    chain.to = chain
    chain.be = chain
    if (!negated) chain.not = buildChain(true)
    return chain
  }
  return buildChain(false)
}

function runScripts(events, listen, context) {
  for (const event of events ?? []) {
    if (event.listen !== listen) continue
    const code = Array.isArray(event.script?.exec)
      ? event.script.exec.join("\n")
      : String(event.script?.exec ?? "")
    if (code.trim()) {
      vm.runInNewContext(code, context)
    }
  }
}

test("Postman QA API smoke tests", async (t) => {
  const { origin } = await startPgliteApp(t)
  for (const id of caseIds) {
    await t.test(`NEG-API-${id}`, async () => {
      const phase = id.slice(1, id.indexOf("-"))
      const file = new URL(
        `../../../qa-api/qa-negative-phase-${phase}.json`,
        import.meta.url,
      )
      const collection = JSON.parse(await readFile(file, "utf8"))
      const item = findCase(collection.item, `[NEG-API-${id}]`)
      assert.ok(item, `Missing case ${id} in ${file.pathname}`)

      const vars = { baseUrl: origin }
      let skipped = false
      let testCount = 0
      const failures = []

      const expectFn = Object.assign(
        (actual, msg) => createExpect(actual, msg),
        {
          fail: (reason) => assert.fail(reason),
        },
      )

      const pm = {
        variables: { get: (key) => vars[key] },
        execution: {
          skipRequest: () => {
            skipped = true
          },
        },
        test: (name, fn) => {
          testCount += 1
          try {
            fn()
          } catch (error) {
            failures.push(
              `${name}: ${error instanceof Error ? error.message : String(error)}`,
            )
          }
        },
        expect: expectFn,
        response: undefined,
      }

      runScripts(item.event, "prerequest", { pm })
      assert.equal(skipped, false, `Prerequest skipped case ${id}`)

      const rawUrl = String(item.request.url?.raw ?? "").replace(
        /\{\{(\w+)\}\}/g,
        (_, key) => String(vars[key] ?? ""),
      )
      const headers = new Headers()
      for (const h of item.request.header ?? []) {
        if (!h.disabled && h.key) headers.set(h.key, h.value ?? "")
      }

      const response = await fetch(rawUrl, {
        method: item.request.method,
        headers,
        body: item.request.body?.raw,
        redirect: "manual",
        signal: AbortSignal.timeout(30_000),
      })
      const rawText = await response.text()

      pm.response = {
        code: response.status,
        headers: { get: (key) => response.headers.get(key) },
        json: () => JSON.parse(rawText),
      }

      runScripts(item.event, "test", { pm })

      assert.deepEqual(failures, [])
      assert.ok(testCount > 0, "Expected Postman assertions to run")
    })
  }
})
