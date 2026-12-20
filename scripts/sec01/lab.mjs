import { execFileSync } from "node:child_process"
import { randomUUID, randomBytes } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import assert from "node:assert/strict"
const id = "sec01-" + randomUUID()
const label = "converyn.run=" + id
const image =
  "sha256:3950ad7c3148ca2175ef1b6c36c9efbf78957ae8fbe8b3a5d7c35af50500382f"
const env = {
  ...process.env,
  POSTGRES_PASSWORD: randomBytes(32).toString("hex"),
}
assert(
  !env.DOCKER_HOST &&
    !env.DOCKER_CONTEXT &&
    !env.DOCKER_CONFIG &&
    !env.DOCKER_TLS_VERIFY,
)
function docker(...args) {
  try {
    return execFileSync("docker", ["--context", "desktop-linux", ...args], {
      encoding: "utf8",
      timeout: 20000,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    }).trim()
  } catch {
    throw Error("Docker operation failed: " + args[0] + " " + args[1])
  }
}
assert.equal(
  docker(
    "context",
    "inspect",
    "desktop-linux",
    "--format",
    "{{.Endpoints.docker.Host}}",
  ),
  "npipe:////./pipe/dockerDesktopLinuxEngine",
)
const inspect = (type, key) => JSON.parse(docker(type, "inspect", key))[0]
assert.equal(inspect("image", image).Id, image)
console.log(id, image)
const owned = (type) =>
  docker(type, "ls", "-aq", "--no-trunc", "--filter", "label=" + label)
const network = () =>
  docker("network", "ls", "-q", "--no-trunc", "--filter", "label=" + label)
try {
  const net = docker(
    "network",
    "create",
    "--internal",
    "--driver",
    "bridge",
    "--opt",
    "com.docker.network.bridge.gateway_mode_ipv4=isolated",
    "--label",
    label,
    id,
  )
  const check = () => {
    const n = inspect("network", net)
    assert(
      n.Internal &&
        n.Driver === "bridge" &&
        !n.EnableIPv6 &&
        n.Options["com.docker.network.bridge.gateway_mode_ipv4"] ===
          "isolated" &&
        n.Labels["converyn.run"] === id,
    )
    return Object.keys(n.Containers ?? {})
  }
  assert.deepEqual(check(), [])
  const db = docker(
    "run",
    "-d",
    "--pull=never",
    "--name",
    id,
    "--label",
    label,
    "--network",
    net,
    "--dns",
    "127.0.0.1",
    "--cpus",
    "1",
    "--memory",
    "512m",
    "--memory-swap",
    "512m",
    "--pids-limit",
    "100",
    "--tmpfs",
    "/var/lib/postgresql/data:rw,size=256m",
    "-e",
    "POSTGRES_PASSWORD",
    "-e",
    "POSTGRES_USER=labowner",
    "-e",
    "POSTGRES_DB=sec01",
    image,
    "timeout",
    "150",
    "docker-entrypoint.sh",
    "postgres",
    "-c",
    "listen_addresses=127.0.0.1",
    "-c",
    "shared_preload_libraries=pg_stat_statements",
    "-c",
    "statement_timeout=3000",
  )
  const verify = () => {
    assert.deepEqual(check(), [db])
    const c = inspect("container", db)
    assert(
      c.Image === image &&
        c.State.Running &&
        c.Config.Labels["converyn.run"] === id &&
        Object.keys(c.NetworkSettings.Networks).length === 1 &&
        !Object.keys(c.HostConfig.PortBindings ?? {}).length &&
        c.Mounts.every((m) => m.Type === "tmpfs") &&
        c.HostConfig.Tmpfs["/var/lib/postgresql/data"],
    )
  }
  verify()
  console.log("isolated", net, db)
  for (let i = 0; i < 30; i++) {
    if (
      docker(
        "exec",
        db,
        "sh",
        "-c",
        "pg_isready -h 127.0.0.1 -U labowner -d sec01 || true",
      ).endsWith("accepting connections")
    )
      break
    await delay(1000)
  }
  verify()
  const sql = (q) =>
    docker(
      "exec",
      db,
      "psql",
      "-XAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "labowner",
      "-d",
      "sec01",
      "-c",
      q,
    )
  const identity = sql(
    "select current_database(),current_user,pg_get_userbyid(datdba),current_setting('listen_addresses'),system_identifier from pg_database,pg_control_system() where datname=current_database()",
  )
  assert.match(identity, /^sec01\|labowner\|labowner\|127\.0\.0\.1\|\d+$/)
  console.log(identity, sql("show server_version"))
  assert.equal(
    sql("select count(*) from pg_tables where schemaname='public'"),
    "0",
  )
  sql(
    "create extension pg_stat_statements; create table marker(run text); insert into marker values ('" +
      id +
      "')",
  )
  assert.equal(sql("select run from marker"), id)
  assert.equal(sql("select count(*)>0 from pg_stat_statements"), "t")
  verify()
  console.log("marker and SQL statistics verified")
} finally {
  const c = owned("container")
  if (
    c &&
    /^[a-f0-9]{64}$/.test(c) &&
    inspect("container", c).Name === "/" + id
  )
    docker("container", "rm", "-fv", c)
  const n = network()
  if (n && /^[a-f0-9]{64}$/.test(n) && inspect("network", n).Name === id)
    docker("network", "rm", n)
  assert.equal(
    owned("container") +
      network() +
      docker("volume", "ls", "-q", "--filter", "label=" + label),
    "",
  )
  console.log("owned inventory empty")
}
