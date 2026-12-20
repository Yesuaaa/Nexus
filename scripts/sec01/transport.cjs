// Two fixed endpoints. Neither peer takes host or port input.
async function start() {
  const net = await import("node:net")
  const fs = await import("node:fs")
  const socket = "/handoff/web.sock"
  const web = { host: "127.0.0.1", port: 5173 }
  function relay(from, to) {
    net
      .createServer((client) => {
        const peer = net.connect(to)
        client.on("error", () => peer.destroy())
        peer.on("error", () => client.destroy())
        client.on("close", () => peer.destroy())
        peer.on("close", () => client.destroy())
        client.pipe(peer).pipe(client)
      })
      .listen(from, () => {
        if (from === socket) fs.chmodSync(socket, 0o666)
      })
  }
  function witness(ports) {
    for (const port of ports)
      net.createServer((c) => c.end()).listen(port, "127.0.0.1")
  }
  if (process.argv[2] === "observer") {
    relay(web, socket)
    witness([18443])
  } else if (process.argv[2] === "web") {
    relay(socket, web)
    witness([12375, 18080])
  } else throw Error("unknown lane")
}
start()
