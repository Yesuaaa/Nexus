import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import { createReadStream, readFileSync, realpathSync } from "node:fs"
import { resolve } from "node:path"
import { qaRevision } from "../sec01/gate.mjs"
import { checkDatabase } from "./controls.mjs"
import advisory from "./advisory.json" with { type: "json" }

const call = (file, ...args) =>
  execFileSync(file, args, {
    encoding: "utf8",
    timeout: 90000,
    stdio: "pipe",
  }).trim()
const docker = (...args) =>
  call("docker", "--context", "desktop-linux", ...args)
assert.equal(process.argv.length, 3)
assert.equal(
  call("git", "branch", "--show-current"),
  "440-testsec-security-penetration-performance-and-reliability-phases",
)
assert.equal(call("git", "rev-parse", "HEAD"), qaRevision)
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
const label = "qa.offline=" + randomUUID()
const cache = resolve(".local-testing/qa-cache")
async function verify(path, expected) {
  assert.equal(realpathSync(path), path)
  const hash = createHash("sha256")
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  assert.equal(hash.digest("hex"), expected)
}
function worker(image, source, target, script) {
  const key = docker(
    "create",
    "--label",
    label,
    "--network=none",
    "--pull=never",
    "--cpus=1",
    "--memory=2g",
    "--pids-limit=128",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--user=65534",
    "--mount",
    "type=bind,src=" + source + ",dst=" + target + ",readonly",
    "--entrypoint=/bin/sh",
    "sha256:" + image,
    "-ec",
    "export HOME=/tmp; cd /tmp; test ! -e /var/run/docker.sock; test $(wc -l < /proc/net/route) -eq 1; " +
      script,
  )
  const c = JSON.parse(docker("inspect", key))[0]
  assert.equal(c.Image, "sha256:" + image)
  assert.equal(c.HostConfig.NetworkMode, "none")
  assert(
    !c.HostConfig.Privileged &&
      !Object.keys(c.HostConfig.PortBindings ?? {}).length,
  )
  assert.equal(c.Mounts.length, 1)
  assert(!c.Mounts[0].RW && c.Mounts[0].Destination === target)
  const output = docker("start", "-a", key)
  assert.equal(docker("inspect", "--format", "{{.State.ExitCode}}", key), "0")
  return output
}

async function trivy() {
  checkDatabase(advisory, advisory)
  const source = resolve(cache, advisory.folder, "db")
  const meta = JSON.parse(
    readFileSync(resolve(source, "metadata.json"), "utf8"),
  )
  checkDatabase(meta, advisory)
  await verify(resolve(source, "trivy.db"), advisory.sha256)
  const result = JSON.parse(
    worker(
      "6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36",
      source,
      "/tmp/cache/db",
      `mkdir sample
echo '{"name":"qa","lockfileVersion":3,"packages":{"node_modules/qa-fixture":{"version":"1.0.0"}}}' > sample/package-lock.json
trivy fs --cache-backend memory --cache-dir /tmp/cache --offline-scan --skip-db-update --skip-java-db-update --skip-check-update --scanners vuln --list-all-pkgs --format json sample`,
    ),
  )
  assert(
    result.Results.some((r) =>
      r.Packages?.some((p) => p.Name === "qa-fixture"),
    ),
  )
  console.log(
    "offline fixture parsed, schema 2",
    meta.UpdatedAt,
    meta.NextUpdate,
  )
}

async function community() {
  const file = resolve(cache, "community-2026.12.4/community.jar")
  await verify(
    file,
    "52c8562165b23322092c1e670966a342f430e8131eec811bf90cd70530dac87c",
  )
  const output = worker(
    "c49679030e6d840bd2ec87f6f0fe4bef44f788db4b80128c2b09f71563aa1a7f",
    file,
    "/tmp/community.jar",
    `java -version 2>&1
timeout 45 java -Duser.home=/tmp -Djava.awt.headless=true -jar /tmp/community.jar --help 2>&1`,
  )
  assert.match(output, /openjdk version "21\./)
  assert.match(output, /--help|--config-file/)
  console.log(
    "Burp Desktop 2026.12.4 checksum and help verified",
    output.match(/openjdk version "[0-9.]+"/)?.[0],
  )
}
console.log(qaRevision, label)
try {
  if (process.argv[2] === "trivy") await trivy()
  else if (process.argv[2] === "community") await community()
  else throw Error("unknown offline profile")
} catch {
  console.error(
    "offline check failed",
    process.argv[2] === "trivy" ? "database" : "runtime",
  )
  process.exitCode = 1
} finally {
  for (const key of docker(
    "ps",
    "-aq",
    "--no-trunc",
    "--filter",
    "label=" + label,
  )
    .split("\n")
    .filter(Boolean))
    docker("rm", "-fv", key)
  assert.equal(docker("ps", "-aq", "--filter", "label=" + label), "")
  console.log("offline containers absent")
}
