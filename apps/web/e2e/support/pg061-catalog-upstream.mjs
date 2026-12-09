import { createServer } from "node:http"

const lanes = new Map()

createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1")
  const lane = request.headers["x-pg061-held-catalog"]
  if (
    request.method === "GET" &&
    url.pathname === "/api/services" &&
    typeof lane === "string" &&
    /^pg061-[a-f0-9-]{36}$/.test(lane)
  ) {
    const receipt = { received: true, closed: false }
    lanes.set(lane, receipt)
    const timer = setTimeout(() => {
      response.writeHead(503).end()
    }, 15000)
    response.once("close", () => {
      clearTimeout(timer)
      receipt.closed = !response.writableEnded
    })
    return
  }
  if (request.method === "GET" && url.pathname === "/__pg061/receipt") {
    response.writeHead(200, { "Content-Type": "application/json" })
    response.end(JSON.stringify(lanes.get(url.searchParams.get("lane")) ?? {}))
    return
  }
  response.writeHead(404).end()
}).listen(5274, "127.0.0.1")
