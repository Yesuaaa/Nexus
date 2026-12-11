import assert from "node:assert/strict"
import { test } from "node:test"
import {
  getCurrentAccount,
  getToken,
  PortalAccessError,
  signIn,
  signInToPortal,
  signOut,
  clearToken,
  apiRequest,
  apiStreamRequest,
  ApiError,
  register,
} from "../src/features/auth/api/auth-api.ts"

test("[PG-001-F001-A001-T001] getToken returns null when sessionStorage access throws", (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("Storage access blocked")
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })

  assert.equal(getToken(), null)
})

for (const operation of ["login", "register"]) {
  test(`${operation} rejects malformed authentication responses before writing credentials`, async (t) => {
    const values = new Map()
    let writes = 0
    const descriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      "sessionStorage",
    )
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      value: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => {
          writes++
          values.set(key, String(value))
        },
        removeItem: (key) => values.delete(key),
      },
    })
    t.after(() => {
      if (descriptor)
        Object.defineProperty(globalThis, "sessionStorage", descriptor)
      else delete globalThis.sessionStorage
    })

    const valid = {
      token: "valid-access",
      refreshToken: "valid-refresh",
      expiresIn: 900,
      user: { id: "user-1", role: "USER" },
    }
    let payload = valid
    t.mock.method(globalThis, "fetch", async (url) => {
      assert.equal(url, `/api/auth/${operation}`)
      return Response.json(payload, {
        status: operation === "register" ? 201 : 200,
      })
    })
    const authenticate = () =>
      operation === "login"
        ? signIn("member@example.com", "CorrectHorse123!")
        : register({
            fullName: "Member",
            contactNumber: "08123456789",
            email: "member@example.com",
            password: "CorrectHorse123!",
          })

    const invalid = [
      null,
      [],
      {},
      { ...valid, user: null },
      { ...valid, user: [] },
    ]
    for (const field of ["token", "refreshToken", "expiresIn"]) {
      for (const value of [null, undefined, "", "   ", 0, -1, true, {}, []]) {
        invalid.push({ ...valid, [field]: value })
      }
    }
    for (const existing of [false, true]) {
      values.clear()
      if (existing) {
        values.set("nexus.auth.token", "existing-access")
        values.set("nexus.auth.refreshToken", "existing-refresh")
      }
      const before = new Map(values)
      for (payload of invalid) {
        await assert.rejects(
          authenticate(),
          (error) => error instanceof ApiError && error.status === 502,
        )
        assert.deepEqual(values, before)
        assert.equal(writes, 0)
      }
    }
    payload = valid
    assert.deepEqual(await authenticate(), valid.user)
    assert.equal(values.get("nexus.auth.token"), valid.token)
    assert.equal(values.get("nexus.auth.refreshToken"), valid.refreshToken)
  })
}

test("sign-in through the wrong portal revokes and clears the new session", async (t) => {
  const values = new Map()
  let logouts = 0
  const account = {
    id: "client-1",
    email: "client@example.com",
    fullName: "Client Account",
    contactNumber: null,
    role: "USER",
    permissions: ["dashboard:read"],
    createdAt: "2026-01-01T00:00:00.000Z",
  }

  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "/api/auth/login")
      return Response.json({
        token: "client-session",
        refreshToken: "client-refresh",
        expiresIn: 900,
        user: account,
      })
    assert.equal(url, "/api/auth/logout")
    assert.equal(options.headers.get("Authorization"), "Bearer client-session")
    logouts++
    return new Response(null, { status: 204 })
  })
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })

  await assert.rejects(
    signInToPortal(account.email, "correct password", "workforce"),
    (error) =>
      error instanceof PortalAccessError && error.portal === "workforce",
  )
  assert.equal(logouts, 1)
  assert.equal(values.has("nexus.auth.token"), false)
  assert.equal(values.has("nexus.auth.refreshToken"), false)
})

test("stream requests renew expired access tokens and preserve the unread response body", async (t) => {
  const values = new Map([
    ["nexus.auth.token", "expired"],
    ["nexus.auth.refreshToken", "refresh"],
  ])
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })
  const controller = new AbortController()
  let refreshes = 0
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "/api/auth/refresh") {
      refreshes++
      return Response.json({
        token: "fresh",
        refreshToken: "rotated",
        expiresIn: 900,
      })
    }
    assert.equal(url, "/api/request-conversations/booking/events")
    assert.equal(options.signal, controller.signal)
    if (options.headers.get("Authorization") === "Bearer expired")
      return Response.json(
        { error: "Expired", code: "ACCESS_TOKEN_EXPIRED" },
        { status: 401 },
      )
    assert.equal(options.headers.get("Authorization"), "Bearer fresh")
    return new Response("event: connected\ndata: {}\n\n", {
      headers: { "Content-Type": "text/event-stream" },
    })
  })
  const response = await apiStreamRequest(
    "/api/request-conversations/booking/events",
    { signal: controller.signal },
  )
  assert.equal(response.bodyUsed, false)
  assert.equal(await response.text(), "event: connected\ndata: {}\n\n")
  assert.equal(refreshes, 1)
})

test("sign-in stores its session and authenticated requests send one bearer token", async (t) => {
  const values = new Map()
  const account = {
    id: "user-1",
    email: "jane@example.com",
    fullName: "Jane Doe",
    contactNumber: null,
    role: "USER",
    permissions: ["dashboard:read", "profile:read", "profile:change-password"],
    createdAt: "2026-01-01T00:00:00.000Z",
  }
  const requests = []

  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options })
    if (url === "/api/auth/login") {
      return Response.json({
        token: "session-token",
        user: account,
        expiresIn: 60,
        refreshToken: "refresh-token",
      })
    }
    if (url === "/api/auth/me") return Response.json({ user: account })
    return new Response(null, { status: 204 })
  })
  const storageDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (storageDescriptor) {
      Object.defineProperty(globalThis, "sessionStorage", storageDescriptor)
    } else {
      delete globalThis.sessionStorage
    }
  })

  assert.deepEqual(
    await signIn(account.email, "correct horse battery staple"),
    account,
  )
  assert.equal(getToken(), "session-token")
  assert.equal(values.get("nexus.auth.refreshToken"), "refresh-token")
  assert.equal(
    requests[0].options.headers.get("Content-Type"),
    "application/json",
  )
  assert.equal(requests[0].options.headers.has("Authorization"), false)

  assert.deepEqual(await getCurrentAccount(), { user: account })
  assert.equal(
    requests[1].options.headers.get("Authorization"),
    "Bearer session-token",
  )

  await signOut()
  assert.equal(
    requests[2].options.headers.get("Authorization"),
    "Bearer session-token",
  )
  assert.equal(getToken(), null)
  assert.equal(values.has("nexus.auth.refreshToken"), false)
})

test("sign-out always clears this tab and reports whether the server session ended", async (t) => {
  const values = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })
  let reply
  t.mock.method(globalThis, "fetch", async () => reply())
  const cases = [
    ["ended", true, () => new Response(null, { status: 204 })],
    [
      "network down",
      false,
      () => {
        throw new TypeError("Failed to fetch")
      },
    ],
    [
      "server error",
      false,
      () => Response.json({ error: "Unavailable" }, { status: 503 }),
    ],
    [
      "session already gone",
      true,
      () => Response.json({ error: "Invalid session" }, { status: 401 }),
    ],
    [
      "another request cleared the tokens first",
      true,
      () => {
        clearToken()
        return new Response(null, { status: 204 })
      },
    ],
  ]
  for (const [name, ended, respond] of cases) {
    values.set("nexus.auth.token", "access")
    values.set("nexus.auth.refreshToken", "refresh")
    reply = respond
    assert.equal(await signOut(), ended, name)
    assert.equal(values.size, 0, name)
  }
})

test("a delayed refresh cannot restore a signed-out session", async (t) => {
  const values = new Map([
    ["nexus.auth.token", "expired"],
    ["nexus.auth.refreshToken", "refresh"],
  ])
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })
  let release
  let started
  const refreshStarted = new Promise((resolve) => {
    started = resolve
  })
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === "/api/auth/refresh") {
      started()
      await new Promise((resolve) => {
        release = resolve
      })
      return Response.json({
        token: "fresh",
        refreshToken: "rotated",
        expiresIn: 900,
      })
    }
    return Response.json(
      { error: "Expired", code: "ACCESS_TOKEN_EXPIRED" },
      { status: 401 },
    )
  })
  const pending = getCurrentAccount()
  await refreshStarted
  clearToken()
  release()
  await assert.rejects(pending, (error) => error.status === 409)
  assert.equal(values.size, 0)
})

test("an old mutation is never replayed under a newly signed-in account", async (t) => {
  const values = new Map([
    ["nexus.auth.token", "account-a"],
    ["nexus.auth.refreshToken", "refresh-a"],
  ])
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })
  let release
  let started
  let mutations = 0
  const requestStarted = new Promise((resolve) => {
    started = resolve
  })
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === "/api/auth/login")
      return Response.json({
        token: "account-b",
        refreshToken: "refresh-b",
        expiresIn: 900,
        user: { id: "b" },
      })
    mutations++
    started()
    await new Promise((resolve) => {
      release = resolve
    })
    return Response.json(
      { error: "Expired", code: "ACCESS_TOKEN_EXPIRED" },
      { status: 401 },
    )
  })
  const pending = apiRequest("/api/example", { method: "DELETE" })
  await requestStarted
  clearToken()
  await signIn("b@example.com", "password")
  release()
  await assert.rejects(pending, (error) => error.status === 409)
  assert.equal(mutations, 1)
  assert.equal(getToken(), "account-b")
  assert.equal(values.get("nexus.auth.refreshToken"), "refresh-b")
})

test("response bodies and earlier login attempts cannot overwrite a newer session", async (t) => {
  const values = new Map([
    ["nexus.auth.token", "account-a"],
    ["nexus.auth.refreshToken", "refresh-a"],
  ])
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })
  for (const scenario of ["profile", "login", "error"]) {
    let release
    let started
    const bodyStarted = new Promise((resolve) => {
      started = resolve
    })
    const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
      const isNewLogin =
        url === "/api/auth/login" &&
        JSON.parse(options.body).email === "b@example.com"
      if (isNewLogin)
        return Response.json({
          token: "account-b",
          refreshToken: "refresh-b",
          expiresIn: 900,
          user: { id: "b" },
        })
      const response = Response.json(
        {},
        { status: scenario === "error" ? 401 : 200 },
      )
      t.mock.method(response, "json", async () => {
        started()
        await new Promise((resolve) => {
          release = resolve
        })
        return scenario === "login"
          ? {
              token: "account-a",
              refreshToken: "refresh-a",
              expiresIn: 900,
              user: { id: "a" },
            }
          : scenario === "error"
            ? { error: "Invalid session" }
            : { user: { id: "a" } }
      })
      return response
    })
    const pending =
      scenario === "login"
        ? signIn("a@example.com", "password")
        : getCurrentAccount()
    await bodyStarted
    await signIn("b@example.com", "password")
    release()
    await assert.rejects(pending, (error) => error.status === 409)
    assert.equal(getToken(), "account-b")
    mock.mock.restore()
  }
})

test("a refresh body cannot change storage after another login attempt starts", async (t) => {
  const values = new Map([
    ["nexus.auth.token", "expired"],
    ["nexus.auth.refreshToken", "original-refresh"],
  ])
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })
  let release
  let started
  const bodyStarted = new Promise((resolve) => {
    started = resolve
  })
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === "/api/auth/login")
      return Response.json({ error: "Wrong password" }, { status: 401 })
    if (url === "/api/auth/refresh") {
      const response = Response.json({})
      t.mock.method(response, "json", async () => {
        started()
        await new Promise((resolve) => {
          release = resolve
        })
        return {
          token: "late-fresh",
          refreshToken: "late-rotated",
          expiresIn: 900,
        }
      })
      return response
    }
    return Response.json(
      { error: "Expired", code: "ACCESS_TOKEN_EXPIRED" },
      { status: 401 },
    )
  })
  const pending = getCurrentAccount()
  await bodyStarted
  await assert.rejects(
    signIn("b@example.com", "wrong"),
    (error) => error.status === 401,
  )
  release()
  await assert.rejects(pending, (error) => error.status === 409)
  assert.equal(getToken(), "expired")
  assert.equal(values.get("nexus.auth.refreshToken"), "original-refresh")
})

test("concurrent expired requests share a refresh and retry once", async (t) => {
  const values = new Map([
    ["nexus.auth.token", "expired"],
    ["nexus.auth.refreshToken", "original-refresh"],
  ])
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  )
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor)
    else delete globalThis.sessionStorage
  })
  let refreshes = 0
  let refreshStatus = 200
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "/api/auth/refresh") {
      refreshes++
      await new Promise((resolve) => setTimeout(resolve, 10))
      return Response.json(
        refreshStatus === 200
          ? { token: "fresh", refreshToken: "rotated", expiresIn: 900 }
          : { error: "Unavailable" },
        { status: refreshStatus },
      )
    }
    if (options.headers.get("Authorization") === "Bearer fresh")
      return Response.json({ user: { id: "user-1" } })
    return Response.json(
      { error: "Expired", code: "ACCESS_TOKEN_EXPIRED" },
      { status: 401 },
    )
  })
  const result = await Promise.all([
    getCurrentAccount(),
    getCurrentAccount(),
    getCurrentAccount(),
  ])
  assert.equal(refreshes, 1)
  assert.equal(result.length, 3)
  assert.equal(values.get("nexus.auth.refreshToken"), "rotated")
  values.set("nexus.auth.token", "expired")
  refreshStatus = 503
  await assert.rejects(getCurrentAccount(), (error) => error.status === 503)
  assert.equal(getToken(), "expired")
  assert.equal(values.get("nexus.auth.refreshToken"), "rotated")
  refreshStatus = 401
  await assert.rejects(getCurrentAccount(), (error) => error.status === 401)
  assert.equal(getToken(), null)
  assert.equal(values.has("nexus.auth.refreshToken"), false)
})
