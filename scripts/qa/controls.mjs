import assert from "node:assert/strict"
export function checkDatabase(meta, pin, now = Date.now()) {
  assert.equal(pin.source, "ghcr.io/aquasecurity/trivy-db:2")
  assert.match(pin.folder, /^trivy-[0-9]{8}(-[0-9]+)?$/)
  assert.match(pin.sha256, /^[0-9a-f]{64}$/)
  assert.equal(pin.Version, 2)
  for (const field of ["Version", "UpdatedAt", "NextUpdate"])
    assert.equal(meta[field], pin[field])
  assert(
    Date.parse(meta.UpdatedAt) <= now && now < Date.parse(meta.NextUpdate),
    "refresh advisory cache",
  )
}

export function admitWorker(container, digest, label) {
  const { HostConfig: h, Config: c } = container
  assert.equal(container.State.Status, "created")
  assert.equal(container.Image, "sha256:" + digest)
  assert.equal("qa.fixture=" + c.Labels["qa.fixture"], label)
  assert.equal(h.NetworkMode, "none")
  assert.equal(h.Privileged, false)
  assert.equal(h.PublishAllPorts, false)
  assert.equal(Object.keys(h.PortBindings ?? {}).length, 0)
  assert.equal(container.Mounts.length, 0)
  assert(h.CapDrop.includes("ALL") || h.CapDrop.includes("CAP_ALL"))
  assert(h.SecurityOpt.includes("no-new-privileges"))
  assert.equal(h.NanoCpus, 1e9)
  assert.equal(h.Memory, 1073741824)
  assert.equal(h.PidsLimit, 128)
  assert(["65534", "zap"].includes(c.User))
}

// Only fixed identifiers and numeric outcomes may cross the report boundary.
export function evidence(tool, digest, exit) {
  assert(["semgrep", "gitleaks", "trivy", "zap"].includes(tool))
  assert.match(digest, /^[a-f0-9]{64}$/)
  assert(Number.isInteger(exit))
  return JSON.stringify({ tool, digest, exit, expected: exit === 0 })
}
