import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { qaRevision } from "../sec01/gate.mjs"
import { admitWorker, evidence } from "./controls.mjs"
assert.equal(process.argv.length, 2)
assert.equal(callRevision(), qaRevision)
function callRevision() {
  return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
}
const call = (file, ...args) =>
  execFileSync(file, args, {
    encoding: "utf8",
    timeout: 45000,
    stdio: "pipe",
  }).trim()
const docker = (...args) =>
  call("docker", "--context", "desktop-linux", ...args)
assert.equal(
  call("git", "branch", "--show-current"),
  "440-testsec-security-penetration-performance-and-reliability-phases",
)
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
const label = "qa.fixture=" + randomUUID()
const profiles = [
  [
    "semgrep",
    "2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40",
    `echo QA_MARKER > sample.txt
echo QA_CONTROL > clean.txt
echo '{"rules":[{"id":"fixture","languages":["generic"],"message":"fixture","severity":"INFO","pattern":"QA_MARKER"}]}' > rules.json
semgrep scan --metrics=off --disable-version-check --config rules.json --json sample.txt clean.txt`,
    (x) =>
      x.results.length === 1 &&
      x.results[0].path === "sample.txt" &&
      x.paths.scanned.length === 2 &&
      x.errors.length === 0,
  ],
  [
    "trivy",
    "6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36",
    `mkdir sample
echo '{"name":"qa","lockfileVersion":3,"packages":{"node_modules/qa-fixture":{"version":"1.0.0"}}}' > sample/package-lock.json
trivy fs --offline-scan --skip-db-update --skip-java-db-update --skip-check-update --format cyclonedx sample`,
    (x) => x.components.some((c) => c.name === "qa-fixture"),
  ],
  [
    "gitleaks",
    "691af3c7c5a48b16f187ce3446d5f194838f91238f27270ed36eef6359a574d9",
    `mkdir sample
echo QA_MARKER > sample/sample.txt
echo QA_CONTROL > sample/clean.txt
printf '[[rules]]\\nid="fixture"\\ndescription="fixture"\\nregex="QA_MARKER"\\n' > rules.toml
gitleaks dir --config rules.toml --no-banner --redact=100 --exit-code 0 --report-format json --report-path result.json sample >&2
cat result.json`,
    (x) =>
      x.length === 1 &&
      x[0].RuleID === "fixture" &&
      !JSON.stringify(x).includes("QA_MARKER"),
  ],
  [
    "zap",
    "d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c",
    "/zap/zap.sh -version",
    (x) => x.includes("2.17.1"),
  ],
]
console.log(call("git", "rev-parse", "HEAD"), label)
for (const [tool, digest, script, check] of profiles) {
  try {
    const key = docker(
      "create",
      "--rm",
      "--pull=never",
      "--network=none",
      "--label",
      label,
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges",
      "--memory=1g",
      "--cpus=1",
      "--pids-limit=128",
      "--user",
      tool === "zap" ? "zap" : "65534",
      "--entrypoint",
      "/bin/sh",
      "sha256:" + digest,
      "-ec",
      "export HOME=/tmp; cd /tmp; test ! -e /var/run/docker.sock; test $(wc -l < /proc/net/route) -eq 1; " +
        script,
    )
    const metadata = JSON.parse(docker("container", "inspect", key))[0]
    admitWorker(metadata, digest, label)
    const output = docker("start", "-a", key)
    assert(check(tool === "zap" ? output : JSON.parse(output)))
    console.log(evidence(tool, digest, 0))
  } catch (error) {
    console.log(evidence(tool, digest, error.status || 1))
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
  }
}
console.log("fixture containers absent")
