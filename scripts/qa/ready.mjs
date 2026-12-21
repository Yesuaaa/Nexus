import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { randomBytes } from "node:crypto"
import { setTimeout as sleep } from "node:timers/promises"
import { profile as moduleProfile } from "./modules.mjs"

const images = {
  load: "d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276",
  prom: "63805ebb8d2b3920190daf1cb14a60871b16fd38bed42b857a3182bc621f4996",
  grafana: "74144189b38447facf737dfd0f3906e42e0776212bf575dc3334c3609183adf7",
}
const read = (file) => readFileSync("scripts/" + file, "utf8")
const limits = {
  p95: 1000,
  lcp: 30000,
  memory: 0.95,
  duration: 12,
  queryMs: 5000,
}
export async function run({
  node,
  sql,
  actors,
  liveChecks,
  d,
  invoke,
  members,
  label,
  inspect,
  id,
}) {
  const observer = (code) => node("observer", code)
  const state = () =>
    sql(
      "select md5(string_agg(row_to_json(r)::text, '' order by id)) from \"ServiceRequest\" r",
    )
  const db = () =>
    sql(
      "select sum(calls),sum(total_exec_time), (select count(*) from pg_stat_activity where datname=current_database()) from pg_stat_statements where userid='qa_app'::regrole",
    )
      .split("|")
      .map(Number)
  const target = moduleProfile("shared", actors)
  const before = state(),
    start = db()
  console.log(
    "postgres",
    sql(
      "select current_setting('server_version'),extversion from pg_extension where extname='pg_stat_statements'",
    ),
  )
  console.log(
    "playwright",
    observer("console.log(require('playwright/package.json').version)"),
  )
  console.log(
    observer(
      read("sec01/browser.cjs") +
        "\nmodule.exports.run(" +
        JSON.stringify([null, ...actors]) +
        ")",
    ),
  )
  assert.equal(
    sql(
      'select count(distinct "userId") from "Session" where "expiresAt">now()',
    ),
    "8",
  )
  assert.equal(sql(`select count(*) from "Session" where "userId"='c2'`), "0")
  for (const profile of target.viewports) {
    liveChecks()
    const args = [target.actor, target.path, profile].map((value) =>
      JSON.stringify(value),
    )
    const result = JSON.parse(
      observer(
        read("sec01/frontend.cjs") +
          "\nmodule.exports.run(" +
          args.join(",") +
          ")",
      ),
    )
    console.log(profile, result.version, result.metrics)
    assert(result.metrics[0] > 0 && result.metrics[0] < limits.lcp)
  }
  const network = "container:" + members.observer
  function worker(name, opts, args, input) {
    const image = "sha256:" + images[name]
    assert.equal(inspect("image", image).Id, image)
    return invoke(
      [
        "run",
        input ? "-i" : "-d",
        "--rm",
        "--label",
        label,
        "--name",
        id + "-" + name,
        "--pull=never",
        "--network",
        network,
        "--memory=512m",
        "--cpus=1",
        "--pids-limit=128",
        "--security-opt=no-new-privileges",
        "--cap-drop=ALL",
        ...opts,
        image,
        ...args,
      ],
      input,
    )
  }
  const snapshot = () => {
    const values = {}
    for (const [service, key] of Object.entries(members)) {
      const [usage, cpu] = d(
        "exec",
        key,
        "sh",
        "-c",
        "cat /sys/fs/cgroup/memory.current; head -1 /sys/fs/cgroup/cpu.stat",
      ).split("\n")
      assert(
        +usage < limits.memory * inspect("container", key).HostConfig.Memory,
      )
      values['memory_bytes{service="' + service + '"}'] = +usage
      values['cpu_seconds_total{service="' + service + '"}'] =
        Number(cpu.split(" ")[1]) / 1e6
    }
    return values
  }
  try {
    const samples = []
    const initial = snapshot(),
      began = performance.now()
    for (const vus of target.workloads) {
      assert([1, 2].includes(vus))
      liveChecks()
      const sample = JSON.parse(
        worker(
          "load",
          [],
          ["run", "--quiet", "--no-usage-report", "-"],
          load(vus, limits),
        ),
      )
      assert.equal(sample.requests, 4)
      assert.equal(sample.errors, 0)
      console.log("health", vus, JSON.stringify(sample))
      samples.push(sample)
    }
    const [calls, ms, connections] = db()
    assert(
      calls > start[0] &&
        ms >= start[1] &&
        ms - start[1] < limits.queryMs &&
        state() === before,
    )
    console.log(
      "protected rows unchanged, queries",
      calls - start[0],
      ms - start[1],
      connections,
    )
    const metrics = {
      queries: calls - start[0],
      query_ms: ms - start[1],
      connections,
      available: Number(samples.every((s) => s.errors === 0)),
      ...samples[1],
      ...snapshot(),
    }
    const seconds = (performance.now() - began) / 1000
    for (const key of Object.keys(initial).filter((k) =>
      k.startsWith("cpu_seconds_total"),
    )) {
      metrics[key.replace("cpu_seconds_total", "cpu_percent")] =
        (100 * (metrics[key] - initial[key])) / seconds
    }
    await monitor({ worker, observer, metrics, network, inspect, liveChecks })
  } finally {
    for (const name of Object.keys(images)) {
      const key = d(
        "ps",
        "-aq",
        "--no-trunc",
        "--filter",
        "label=" + label,
        "--filter",
        "name=^/" + id + "-" + name + "$",
      )
      if (key) {
        assert.equal(inspect("container", key).Name, "/" + id + "-" + name)
        d("rm", "-fv", key)
      }
    }
  }
}

function load(vus, { duration, p95 }) {
  return `
import http from "k6/http"
import exec from "k6/execution"
import {sleep} from "k6"
export const options={scenarios:{health:{executor:"shared-iterations",iterations:4,vus:${vus},maxDuration:"${duration}s",gracefulStop:"0s"}},thresholds:{http_reqs:["count==4"],http_req_duration:["p(95)<${p95}"]}}
export default function(){
const r=http.get("http://127.0.0.1:5173/api/health",{redirects:0,timeout:"2s"})
if(r.status!==200||r.json("status")!=="ok")exec.test.abort("health")
sleep(0.5)
}
export function handleSummary({metrics:m}){return {stdout:JSON.stringify({requests:m.http_reqs.values.count,rps:m.http_reqs.values.rate,errors:m.http_req_failed.values.rate,p95_ms:m.http_req_duration.values["p(95)"]})}}
`
}

async function monitor({
  worker,
  observer,
  metrics: data,
  network,
  inspect,
  liveChecks,
}) {
  const password = randomBytes(24).toString("hex")
  const prom = worker(
    "prom",
    ["--entrypoint=/bin/sh"],
    [
      "-ec",
      `echo '{"global":{"scrape_interval":"1s","scrape_timeout":"900ms"},"scrape_configs":[{"job_name":"qa","static_configs":[{"targets":["127.0.0.1:9170"]}]}]}' >/tmp/prom.yml
exec /bin/prometheus --config.file=/tmp/prom.yml --storage.tsdb.path=/tmp/data --web.listen-address=127.0.0.1:9090`,
    ],
  )
  const grafana = worker(
    "grafana",
    [
      "-e",
      "GF_SERVER_HTTP_ADDR=127.0.0.1",
      "-e",
      "GF_ANALYTICS_REPORTING_ENABLED=false",
      "-e",
      "GF_ANALYTICS_CHECK_FOR_UPDATES=false",
      "-e",
      "GF_ANALYTICS_CHECK_FOR_PLUGIN_UPDATES=false",
      "-e",
      "GF_PLUGINS_PREINSTALL_DISABLED=true",
      "-e",
      "GF_SECURITY_ADMIN_PASSWORD=" + password,
    ],
    [],
  )
  await sleep(6000)
  for (const key of [prom, grafana]) {
    const c = inspect("container", key)
    assert(
      c.State.Running &&
        c.HostConfig.NetworkMode === network &&
        !Object.keys(c.HostConfig.PortBindings ?? {}).length,
    )
  }
  liveChecks()
  const lines = Object.entries(data)
    .map(([key, value]) => {
      assert(Number.isFinite(value))
      return "qa_" + key + " " + value + "\n"
    })
    .join("")
  const panels = [
    ...new Set(Object.keys(data).map((k) => k.split("{")[0])),
  ].map((name, i) => ({
    id: i + 1,
    title: name,
    type: "timeseries",
    datasource: { type: "prometheus", uid: "lab" },
    gridPos: { x: (i % 2) * 12, y: Math.floor(i / 2) * 7, w: 12, h: 7 },
    targets: [{ refId: "A", expr: "qa_" + name }],
  }))
  console.log(
    observer(
      "(" +
        publish.toString() +
        ")(" +
        [password, lines, panels].map((v) => JSON.stringify(v)).join(",") +
        ")",
    ),
  )
}

// Sent over stdin to the network-disabled observer. No raw HTTP bodies leave it.
async function publish(password, lines, panels) {
  const server = (await import("node:http"))
    .createServer((_, res) => {
      res.setHeader("Content-Type", "text/plain; version=0.0.4")
      res.end(lines)
    })
    .listen(9170, "127.0.0.1")
  const api = async (path, body) => {
    const r = await fetch("http://127.0.0.1:3000/api/" + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      headers: {
        Authorization:
          "Basic " + Buffer.from("admin:" + password).toString("base64"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    })
    if (!r.ok) throw Error(path)
    return r.json()
  }
  try {
    await new Promise((resolve) => setTimeout(resolve, 3500))
    console.log("datasource")
    await api("datasources", {
      name: "Lab",
      uid: "lab",
      type: "prometheus",
      access: "proxy",
      url: "http://127.0.0.1:9090",
    })
    console.log("dashboard")
    await api("dashboards/db", {
      dashboard: {
        uid: "qa",
        title: "Synthetic workload",
        schemaVersion: 39,
        panels,
      },
    })
    if (
      (await api("dashboards/uid/qa")).dashboard.panels.length !== panels.length
    )
      throw Error("panels")
    for (const panel of panels) {
      const { data } = await api(
        "datasources/proxy/uid/lab/api/v1/query?query=" + panel.targets[0].expr,
      )
      if (!data.result.length) throw Error("empty")
      console.log(
        panel.title,
        data.result.map((item) => item.value[1]).join(","),
      )
    }
    console.log("dashboard verified", panels.length)
  } catch (e) {
    console.log("failed", e.name)
    process.exitCode = 1
  } finally {
    server.close()
  }
}
