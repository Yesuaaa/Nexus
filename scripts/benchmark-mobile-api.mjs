import { randomBytes, randomUUID } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { performance } from "node:perf_hooks"
import { pathToFileURL } from "node:url"

function parseArgs(argv) {
  let url = null
  let iterations = 40
  let concurrency = 10
  let email = "client@nexus.com"
  let password = "Client1234!"
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--url" && argv[i + 1]) {
      url = argv[++i].replace(/\/+$/, "")
    } else if (arg === "--iterations" && argv[i + 1]) {
      iterations = Math.max(5, Number.parseInt(argv[++i], 10) || 40)
    } else if (arg === "--concurrency" && argv[i + 1]) {
      concurrency = Math.max(1, Number.parseInt(argv[++i], 10) || 10)
    } else if (arg === "--email" && argv[i + 1]) {
      email = argv[++i]
    } else if (arg === "--password" && argv[i + 1]) {
      password = argv[++i]
    }
  }
  return { url, iterations, concurrency, email, password }
}

function percentile(sorted, p) {
  if (!sorted.length) return 0
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  )
  return sorted[index]
}

async function runScenario({ name, count, concurrency, requestFn, budgetMs }) {
  const latencies = []
  let errors = 0
  let completed = 0
  const startedAt = performance.now()

  async function worker() {
    while (completed < count) {
      const idx = completed++
      if (idx >= count) break
      const t0 = performance.now()
      try {
        const res = await requestFn(idx)
        await res.arrayBuffer()
        if (!res.ok) errors += 1
      } catch {
        errors += 1
      }
      latencies.push(performance.now() - t0)
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  const totalSec = Math.max(0.001, (performance.now() - startedAt) / 1000)
  latencies.sort((a, b) => a - b)

  const p50 = percentile(latencies, 50)
  const p95 = percentile(latencies, 95)
  const p99 = percentile(latencies, 99)
  const max = latencies[latencies.length - 1] ?? 0
  const rps = count / totalSec
  const status = errors > 0 ? "FAIL" : p95 > budgetMs ? "WARN" : "PASS"

  return {
    name,
    count,
    concurrency,
    rps: rps.toFixed(1),
    p50: p50.toFixed(1),
    p95: p95.toFixed(1),
    p99: p99.toFixed(1),
    max: max.toFixed(1),
    errors,
    budgetMs,
    status,
  }
}

async function startOfflineServer() {
  // Set NODE_ENV=development so auth/write rate limits do not throttle benchmark bursts
  process.env.NODE_ENV = "development"
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")

  const apiRequire = createRequire(
    new URL("../apps/api/package.json", import.meta.url),
  )
  const { PGlite } = await import(
    pathToFileURL(apiRequire.resolve("@electric-sql/pglite")).href
  )
  const { PGLiteSocketServer } = await import(
    pathToFileURL(apiRequire.resolve("@electric-sql/pglite-socket")).href
  )
  const { createApp } = await import("../apps/api/src/app.js")
  const { getPrisma } = await import("../apps/api/src/lib/db.js")

  const db = new PGlite()
  await db.waitReady
  const migrationsDir = new URL(
    "../apps/api/prisma/migrations/",
    import.meta.url,
  )
  for (const name of (await readdir(migrationsDir))
    .filter((entry) => /^\d/.test(entry))
    .sort()) {
    await db.exec(
      await readFile(new URL(`${name}/migration.sql`, migrationsDir), "utf8"),
    )
  }

  const socket = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" })
  await socket.start()
  process.env.DATABASE_URL = `postgresql://postgres:postgres@${socket.getServerConn()}/postgres?sslmode=disable`
  process.env.DATABASE_POOL_MAX = "1"
  delete process.env.DIRECT_URL

  const prisma = getPrisma()
  const server = createApp().listen(0, "127.0.0.1")
  await new Promise((resolve) => server.once("listening", resolve))
  const address = server.address()
  const baseUrl = `http://127.0.0.1:${address.port}`

  // Seed a department with an active head, service, and client account for benchmark scenarios
  const department = await prisma.department.create({
    data: { name: "Benchmark Dept", code: "BENCH" },
  })
  const head = await prisma.user.create({
    data: {
      email: "bench.head@example.com",
      fullName: "Benchmark Head",
      contactNumber: "09171234567",
      passwordHash: "unused",
      role: "STAFF",
      isActive: true,
      departmentId: department.id,
    },
  })
  await prisma.department.update({
    where: { id: department.id },
    data: { headId: head.id },
  })
  const service = await prisma.service.create({
    data: {
      name: "Benchmark Mobile Service",
      description: "Service for mobile API latency benchmarking",
      departments: { connect: { id: department.id } },
      packages: {
        create: {
          name: "Starter",
          description: "Starter tier",
          pricingModel: "FIXED",
          amount: "1000",
          isPricingPublic: true,
        },
      },
    },
    include: { packages: true },
  })

  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: "bench.client@example.com",
      password: "BenchPassword123!",
      fullName: "Benchmark Client",
      contactNumber: "09123456789",
    }),
  })
  const session = await regRes.json()

  // Seed one accepted request + conversation + project so read/write endpoints have real rows
  const reqRes = await fetch(`${baseUrl}/api/client/service-requests`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify({
      serviceId: service.id,
      packageId: service.packages[0].id,
      preferredSpecialistId: null,
      submissionKey: randomUUID(),
      goals: "Benchmark baseline",
      requirements: "Measure throughput and p95 latency",
      expectedTimeline: "2 weeks",
    }),
  })
  const { serviceRequest } = await reqRes.json()
  await prisma.serviceRequest.update({
    where: { id: serviceRequest.id },
    data: { acceptedDepartmentId: department.id, status: "UNDER_REVIEW" },
  })
  await prisma.requestConversation.create({
    data: {
      clientId: session.user.id,
      departmentId: department.id,
      bookings: { connect: { id: serviceRequest.id } },
    },
  })
  await prisma.project.create({
    data: {
      name: "Benchmark Project",
      description: "Active client project",
      clientId: session.user.id,
      requestId: serviceRequest.id,
      status: "IN_PROGRESS",
      startDate: new Date(),
    },
  })

  return {
    baseUrl,
    token: session.token,
    email: "bench.client@example.com",
    password: "BenchPassword123!",
    serviceId: service.id,
    packageId: service.packages[0].id,
    requestId: serviceRequest.id,
    async cleanup() {
      await new Promise((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      })
      await prisma.$disconnect()
      await socket.stop()
      await db.close()
    },
  }
}

async function setupLiveTarget(options) {
  const loginRes = await fetch(`${options.url}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: options.email, password: options.password }),
  })
  if (!loginRes.ok) {
    throw new Error(
      `Live target login failed (${loginRes.status}) at ${options.url}/api/auth/login`,
    )
  }
  const session = await loginRes.json()
  const servicesRes = await fetch(`${options.url}/api/client/services`, {
    headers: { authorization: `Bearer ${session.token}` },
  })
  const { services = [] } = await servicesRes.json()
  const firstService = services[0]
  const convRes = await fetch(`${options.url}/api/request-conversations`, {
    headers: { authorization: `Bearer ${session.token}` },
  })
  const convData = convRes.ok ? await convRes.json() : {}
  const firstConversation = convData.conversations?.[0]

  return {
    baseUrl: options.url,
    token: session.token,
    email: options.email,
    password: options.password,
    serviceId: firstService?.id ?? null,
    packageId: firstService?.packages?.[0]?.id ?? null,
    requestId: firstConversation?.requestId ?? null,
    async cleanup() {},
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const mode = options.url ? `LIVE (${options.url})` : "OFFLINE (PGlite)"
  console.log(`\n=== Nexus Mobile API Benchmark [${mode}] ===`)
  console.log(
    `Iterations: ${options.iterations} | Concurrency: ${options.concurrency}\n`,
  )

  const target = options.url
    ? await setupLiveTarget(options)
    : await startOfflineServer()

  try {
    const authHeaders = {
      authorization: `Bearer ${target.token}`,
      "content-type": "application/json",
      "user-agent": "Nexus-Mobile-Benchmark",
    }

    const scenarios = [
      {
        name: "GET /api/health",
        count: options.iterations,
        concurrency: options.concurrency,
        budgetMs: 50,
        requestFn: () => fetch(`${target.baseUrl}/api/health`),
      },
      {
        name: "POST /api/auth/login (scrypt)",
        count: Math.min(10, options.iterations),
        concurrency: Math.min(4, options.concurrency),
        budgetMs: 500,
        requestFn: () =>
          fetch(`${target.baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              email: target.email,
              password: target.password,
            }),
          }),
      },
      {
        name: "GET /api/auth/me",
        count: options.iterations,
        concurrency: options.concurrency,
        budgetMs: 150,
        requestFn: () =>
          fetch(`${target.baseUrl}/api/auth/me`, { headers: authHeaders }),
      },
      {
        name: "GET /api/client/services",
        count: options.iterations,
        concurrency: options.concurrency,
        budgetMs: 250,
        requestFn: () =>
          fetch(`${target.baseUrl}/api/client/services`, {
            headers: authHeaders,
          }),
      },
      {
        name: "GET /api/client/service-requests",
        count: options.iterations,
        concurrency: options.concurrency,
        budgetMs: 250,
        requestFn: () =>
          fetch(`${target.baseUrl}/api/client/service-requests`, {
            headers: authHeaders,
          }),
      },
      {
        name: "GET /api/request-conversations",
        count: options.iterations,
        concurrency: options.concurrency,
        budgetMs: 250,
        requestFn: () =>
          fetch(`${target.baseUrl}/api/request-conversations`, {
            headers: authHeaders,
          }),
      },
      {
        name: "GET /api/projects",
        count: options.iterations,
        concurrency: options.concurrency,
        budgetMs: 250,
        requestFn: () =>
          fetch(`${target.baseUrl}/api/projects`, { headers: authHeaders }),
      },
      {
        name: "GET /api/projects/calendar",
        count: options.iterations,
        concurrency: options.concurrency,
        budgetMs: 250,
        requestFn: () =>
          fetch(`${target.baseUrl}/api/projects/calendar`, {
            headers: authHeaders,
          }),
      },
    ]

    if (target.serviceId) {
      scenarios.push({
        name: "POST /api/client/service-requests",
        count: Math.min(20, options.iterations),
        concurrency: Math.min(5, options.concurrency),
        budgetMs: 400,
        requestFn: (idx) =>
          fetch(`${target.baseUrl}/api/client/service-requests`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({
              serviceId: target.serviceId,
              packageId: target.packageId,
              preferredSpecialistId: null,
              submissionKey: randomUUID(),
              goals: `Benchmark booking #${idx}`,
              requirements: "Verify write throughput",
              expectedTimeline: "2 weeks",
            }),
          }),
      })
    }

    if (target.requestId) {
      scenarios.push({
        name: "POST /api/request-conversations/:id/messages",
        count: Math.min(20, options.iterations),
        concurrency: Math.min(5, options.concurrency),
        budgetMs: 350,
        requestFn: (idx) =>
          fetch(
            `${target.baseUrl}/api/request-conversations/${target.requestId}/messages`,
            {
              method: "POST",
              headers: authHeaders,
              body: JSON.stringify({
                body: `Benchmark message #${idx}`,
                clientMessageId: randomUUID(),
              }),
            },
          ),
      })
    }

    const results = []
    for (const scenario of scenarios) {
      results.push(await runScenario(scenario))
    }

    console.table(results)

    const failures = results.filter((row) => row.status === "FAIL")
    if (failures.length > 0) {
      console.error(
        `\nBenchmark failed: ${failures.length} endpoint(s) returned errors.`,
      )
      process.exitCode = 1
    } else {
      console.log("\nBenchmark completed with 0 HTTP errors.")
    }
  } finally {
    await target.cleanup()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
