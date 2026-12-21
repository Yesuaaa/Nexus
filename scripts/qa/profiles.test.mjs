import { test } from "node:test"
import assert from "node:assert/strict"
import { profile } from "./modules.mjs"
import { admitWorker, evidence, checkDatabase } from "./controls.mjs"
import pin from "./advisory.json" with { type: "json" }
import { admitReadiness, qaRevision, revision } from "../sec01/gate.mjs"

test("advisory cache requires the pinned source, schema and freshness window", () => {
  const start = Date.parse(pin.UpdatedAt)
  checkDatabase(pin, pin, start)
  for (const now of [start - 1, Date.parse(pin.NextUpdate)])
    assert.throws(() => checkDatabase(pin, pin, now))
  for (const change of [
    { Version: 1 },
    { NextUpdate: "unknown" },
    { folder: "../cache" },
    { source: "untrusted" },
  ])
    assert.throws(() => checkDatabase(pin, { ...pin, ...change }, start))
})

test("fixed routes require known profiles and fixture actors", () => {
  const actors = ["c1", "c2", "s1", "h1", "m1", "m2", "r1"].map((id) => ({
    id,
  }))
  for (const name of [
    "shared",
    "service",
    "department",
    "employee",
    "account",
    "project",
    "attendance",
    "payroll",
    "billing",
    "integration",
  ]) {
    const entry = profile(name, actors)
    assert.equal(
      new URL(entry.path, "http://127.0.0.1:5173").origin,
      "http://127.0.0.1:5173",
    )
    assert.deepEqual(entry.workloads, [1, 2, 1])
    assert.deepEqual(entry.viewports, ["desktop", "mobile"])
    assert.throws(() => profile(name, []))
  }
  for (const value of [
    "__proto__",
    "https://example.invalid",
    "//example.invalid",
    "pg028",
  ])
    assert.throws(() => profile(value, actors))
})

test("admission contract rejects drift and unexpected fields", () => {
  const scope = {
    action: "qa-ready",
    revision: qaRevision,
    origin: "http://127.0.0.1:5173",
    api: "http://127.0.0.1:3001",
    actors: 9,
    departments: 2,
    employees: 4,
    liveChecks: true,
  }
  admitReadiness(scope)
  for (const change of [
    { revision },
    { action: "session-regression" },
    { action: "scan" },
    { action: "zap" },
    { action: "burp" },
    { liveChecks: false },
    { origin: "https://example.invalid" },
    { api: "http://localhost:3001" },
    { override: true },
  ]) {
    assert.throws(() => admitReadiness({ ...scope, ...change }))
  }
})

test("deny worker networking, mounts, missing limits and unexpected identities", () => {
  const digest = "a".repeat(64)
  const c = {
    Image: "sha256:" + digest,
    State: { Status: "created" },
    Mounts: [],
    Config: { User: "zap", Labels: { "qa.fixture": "test" } },
    HostConfig: {
      NetworkMode: "none",
      Privileged: false,
      PublishAllPorts: false,
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges"],
      NanoCpus: 1e9,
      Memory: 1073741824,
      PidsLimit: 128,
    },
  }
  const check = (worker) => admitWorker(worker, digest, "qa.fixture=test")
  check(c)
  for (const change of [
    { NetworkMode: "bridge" },
    { NetworkMode: "host" },
    { PortBindings: { 8080: [] } },
    { Privileged: true },
    { CapDrop: [] },
    { Memory: 0 },
    { PidsLimit: 0 },
    { NanoCpus: 0 },
  ])
    assert.throws(() =>
      check({ ...c, HostConfig: { ...c.HostConfig, ...change } }),
    )
  for (const change of [
    { Image: "other" },
    { Mounts: [{}] },
    { Config: { ...c.Config, User: "root" } },
    { State: { Status: "running" } },
  ])
    assert.throws(() => check({ ...c, ...change }))
})

test("only safe typed fields can enter fixture evidence", () => {
  const digest = "b".repeat(64)
  const marker = "QA_MARKER"
  assert.throws(() => evidence(marker, digest, 0))
  assert.throws(() => evidence("semgrep", marker, 0))
  assert.throws(() => evidence("gitleaks", digest, marker))
  assert.deepEqual(JSON.parse(evidence("gitleaks", digest, 1)), {
    tool: "gitleaks",
    digest,
    exit: 1,
    expected: false,
  })
})
