import { admitReadiness, qaRevision } from "./gate.mjs"
import { execFileSync, spawnSync, spawn } from "node:child_process"
import { readFileSync } from "node:fs"
import { randomUUID, randomBytes, scryptSync, createHash } from "node:crypto"
import assert from "node:assert/strict"
import { setTimeout as sleep } from "node:timers/promises"
const buildRevision = "38c70b00a20924e01cb4d81001cccb5386acbb13"
const qa = process.argv[2] === "qa-ready"
const rev = qa ? qaRevision : "3d3383515209ac2f1bd7434f792b66982fa04cc8"
const git = (...a) =>
  execFileSync("git", a, { encoding: "utf8", maxBuffer: 16000000 }).trim()
const resume = process.argv[2] === "frontend-resume"
const attendanceOnly = ["frontend-attendance", "populated-attendance"].includes(
  process.argv[2],
)
const third = process.argv[2] === "populated-third"
const lane =
  third || process.argv[2] === "populated-attendance"
    ? "populated-ui"
    : resume || attendanceOnly
      ? "frontend-lab"
      : (process.argv[2] ?? "session-regression")
assert(
  [
    "session-regression",
    "qa-ready",
    "frontend-lab",
    "workflow-lab",
    "matrix-lab",
    "closure",
    "contracts",
    "benchmark",
    "relationships",
    "populated-ui",
  ].includes(lane),
)
const populated = [
  "closure",
  "contracts",
  "benchmark",
  "relationships",
  "populated-ui",
].includes(lane)
const extended = qa || lane === "frontend-lab" || populated
function source() {
  assert.equal(
    git("branch", "--show-current"),
    "440-testsec-security-penetration-performance-and-reliability-phases",
  )
  assert.equal(git("rev-parse", "HEAD"), rev)
  const state = git("status", "--porcelain", "--untracked-files=all")
  console.log("source", rev, createHash("sha256").update(state).digest("hex"))
  assert.equal(
    git(
      "diff",
      "--name-only",
      buildRevision,
      rev,
      "--",
      "apps",
      "certs",
      "Dockerfile",
      ".dockerignore",
      "patches",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "package.json",
      ...(qa ? [":(exclude)apps/api/tests/service-verification.test.ts"] : []),
    ),
    "",
  )
  assert.equal(
    git(
      "status",
      "--porcelain",
      "--",
      "apps",
      "certs",
      ".dockerignore",
      "Dockerfile",
      "patches",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "package.json",
    ),
    "",
  )
  assert(process.argv.length <= 3)
  assert.equal(
    createHash("sha256").update(readFileSync("pnpm-lock.yaml")).digest("hex"),
    "96f9c8055ceea9d1adaa7ace9f4c1ca0a4506b1686d57688077d2268ce767562",
  )
  return state
}
source()
const images = {
  migrate: "4c3d71bb2f9b0826f53bfba8033d610da787fa1c0504b26902bcb9f3ae9db40d",
  db: "3950ad7c3148ca2175ef1b6c36c9efbf78957ae8fbe8b3a5d7c35af50500382f",
  api: "98b696417719abc9fbe7b59a8c6938de70290bb81869ae02fe88ebce2108759c",
  web: "f8e00f7efd57d9a096b8852ffdf214b1336b2b1c4c4adfdc4afad3e5280fb8cb",
  observer: "e0bafa03106d70806133ae45ce92dbba0122ab018aff1e8da4cde85023ecebd8",
}
const id = "sec01-" + randomUUID(),
  label = "converyn.run=" + id
const secret = () => randomBytes(32).toString("hex")
const password = secret(),
  url =
    "postgresql://qa_app:" +
    password +
    "@127.0.0.1:5432/sec01?application_name=" +
    id
const env = {
  ...process.env,
  POSTGRES_PASSWORD: secret(),
  JWT_SECRET: secret(),
  DATABASE_URL: url,
  DIRECT_URL: url,
}
assert(!env.DOCKER_HOST && !env.DOCKER_CONFIG && !env.DOCKER_CONTEXT)
const started = Date.now()
function invoke(args, input) {
  try {
    return execFileSync("docker", ["--context", "desktop-linux", ...args], {
      env,
      input,
      timeout: 60000,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 4000000,
    }).trim()
  } catch {
    throw Error("docker " + args[0] + " failed")
  }
}
const d = (...args) => invoke(args)
assert.equal(
  d(
    "context",
    "inspect",
    "desktop-linux",
    "--format",
    "{{.Endpoints.docker.Host}}",
  ),
  "npipe:////./pipe/dockerDesktopLinuxEngine",
)
const inspect = (kind, key) => JSON.parse(d(kind, "inspect", key))[0]
const members = {}
const memory = { migrate: 1024, db: 768, api: 1024, web: 2048, observer: 1536 }
for (const [name, hash] of Object.entries(images)) {
  const img = inspect("image", "sha256:" + hash)
  assert.equal(img.Id, "sha256:" + hash)
  if (["api", "web", "migrate"].includes(name))
    assert.equal(
      img.Config.Labels["org.opencontainers.image.revision"],
      buildRevision,
    )
}
console.log(id)
let net, volume
const mode = (name) =>
  name === "observer" ? "none" : name === "db" ? net : "container:" + members.db
function launch(name, opts, cmd) {
  const container = d(
    "run",
    "-d",
    "--pull=never",
    "--label",
    label,
    "--name",
    id + "-" + name,
    "--network",
    mode(name),
    "--cpus",
    "1",
    "--memory",
    memory[name] + "m",
    "--pids-limit",
    "256",
    "--security-opt",
    "no-new-privileges",
    ...opts,
    "sha256:" + images[name],
    ...cmd,
  )
  members[name] = container
  console.log(name, container)
}
function verify() {
  assert(Date.now() - started < (extended ? 810000 : 210000))
  const n = inspect("network", net)
  assert(
    n.Internal &&
      !n.EnableIPv6 &&
      n.Labels["converyn.run"] === id &&
      n.Options["com.docker.network.bridge.gateway_mode_ipv4"] === "isolated",
  )
  assert.deepEqual(Object.keys(n.Containers), [members.db])
  for (const [name, key] of Object.entries(members)) {
    const c = inspect("container", key),
      h = c.HostConfig
    assert(
      c.State.Running &&
        c.Image === "sha256:" + images[name] &&
        c.Config.Labels["converyn.run"] === id,
    )
    assert(
      !h.Privileged &&
        h.NanoCpus === 1000000000 &&
        h.Memory === memory[name] * 1048576 &&
        h.PidsLimit === 256 &&
        !Object.keys(h.PortBindings ?? {}).length &&
        c.Mounts.every(
          (m) =>
            m.Type === "tmpfs" ||
            (["web", "observer"].includes(name) &&
              m.Type === "volume" &&
              m.Name === volume &&
              m.Destination === "/handoff" &&
              m.RW === (name === "web")),
        ),
    )
    assert(h.SecurityOpt.includes("no-new-privileges"))
    assert.equal(
      c.Config.Cmd[0],
      ["observer", "migrate"].includes(name) ? "sleep" : "timeout",
    )
    assert(
      Number(c.Config.Cmd[1]) > 0 &&
        Number(c.Config.Cmd[1]) <= (extended ? 900 : 240),
    )
    assert.equal(h.NetworkMode, mode(name))
    assert(
      !c.Config.Env.some((x) =>
        /^(SUPABASE|XENDIT|OPENAI|RESEND|SESSION_GEOLOCATION|PAYROLL_|WORKFLOW_|SMTP|AWS_)/.test(
          x,
        ),
      ),
    )
  }
  assert(
    !d("exec", members.db, "cat", "/proc/net/route")
      .split("\n")
      .some((x) => x.trim().split(/\s+/)[1] === "00000000"),
  )
}
const sql = (input) =>
  invoke(
    [
      "exec",
      "-i",
      members.db,
      "psql",
      "-XqAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "labowner",
      "-d",
      "sec01",
    ],
    input,
  )
const node = (name, input) =>
  invoke(["exec", "-i", members[name], "node", "-"], input)
try {
  net = d(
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
  console.log("network", net)
  launch(
    "db",
    [
      "--dns",
      "127.0.0.1",
      "--tmpfs",
      "/var/lib/postgresql/data:rw,size=512m",
      "-e",
      "POSTGRES_PASSWORD",
      "-e",
      "POSTGRES_USER=labowner",
      "-e",
      "POSTGRES_DB=sec01",
    ],
    [
      "timeout",
      extended ? "900" : "240",
      "docker-entrypoint.sh",
      "postgres",
      "-c",
      "listen_addresses=127.0.0.1",
      "-c",
      "shared_preload_libraries=pg_stat_statements",
      "-c",
      "statement_timeout=5000",
    ],
  )
  for (let i = 0; i < 30; i++) {
    if (
      d(
        "exec",
        members.db,
        "sh",
        "-c",
        "pg_isready -h 127.0.0.1 -U labowner -d sec01 || true",
      ).endsWith("accepting connections")
    )
      break
    await sleep(1000)
  }
  verify()
  const identity = () =>
    sql(
      "select current_database(),current_user,pg_get_userbyid(datdba),current_setting('listen_addresses'),system_identifier from pg_database,pg_control_system() where datname=current_database()",
    )
  const cluster = identity()
  assert.match(cluster, /^sec01\|labowner\|labowner\|127\.0\.0\.1\|\d+$/)
  console.log(cluster)
  assert.equal(
    sql("select count(*) from pg_tables where schemaname='public'"),
    "0",
  )
  const files = git(
    "ls-tree",
    "-r",
    "--name-only",
    rev,
    "apps/api/prisma/migrations",
  )
    .split("\n")
    .filter((x) => x.endsWith("/migration.sql"))
  env.DIRECT_URL = env.DATABASE_URL =
    "postgresql://labowner:" + env.POSTGRES_PASSWORD + "@127.0.0.1:5432/sec01"
  launch(
    "migrate",
    ["-e", "DIRECT_URL", "-e", "DATABASE_URL"],
    ["sleep", "120"],
  )
  verify()
  assert.equal(
    node(
      "migrate",
      `const {Client}=require("pg");const c=new Client({connectionString:process.env.DIRECT_URL});c.connect().then(()=>c.query("select current_database(),current_user,pg_get_userbyid(datdba),current_setting('listen_addresses'),system_identifier from pg_database,pg_control_system() where datname=current_database()")).then(r=>console.log(Object.values(r.rows[0]).join('|'))).finally(()=>c.end())`,
    ),
    cluster,
  )
  d(
    "exec",
    members.migrate,
    "node",
    "node_modules/prisma/build/index.js",
    "migrate",
    "deploy",
  )
  assert.equal(
    sql(
      "select count(*) from _prisma_migrations where finished_at is not null",
    ),
    String(files.length),
  )
  console.log("Prisma migrations", files.length)
  assert.equal(
    inspect("container", members.migrate).Config.Labels["converyn.run"],
    id,
  )
  d("rm", "-fv", members.migrate)
  delete members.migrate
  env.DIRECT_URL = env.DATABASE_URL = url
  sql(
    "create extension if not exists pg_stat_statements; create role qa_app login password '" +
      password +
      "'; grant usage on schema public to qa_app; grant select,insert,update,delete on all tables in schema public to qa_app; revoke insert,update,delete on _prisma_migrations from qa_app; grant usage,select on all sequences in schema public to qa_app; create table sec_marker(run text); insert into sec_marker values ('" +
      id +
      "'); grant select on sec_marker to qa_app",
  )
  const actors = ["c1", "c2", "s1", "s2", "h1", "h2", "m1", "m2", "r1"].map(
    (key) => ({
      id: key,
      email: key + "-" + id + "@example.invalid",
      password: secret(),
      dept: /^[sh]/.test(key) ? "d" + key[1] : null,
      role: { c: "USER", s: "STAFF", h: "STAFF", m: "ADMIN", r: "SUPERADMIN" }[
        key[0]
      ],
    }),
  )
  let seed =
    "BEGIN; INSERT INTO \"Department\"(id,name,\"updatedAt\") VALUES ('d1','D1',now()),('d2','D2',now());"
  for (const a of actors) {
    const salt = randomBytes(16),
      hash =
        "scrypt$16384$8$1$" +
        salt.toString("hex") +
        "$" +
        scryptSync(a.password, salt, 64).toString("hex")
    const profile =
      a.id === "m1" ? "'[\"HR\"]'" : a.id === "m2" ? "'[\"PAYROLL\"]'" : "NULL"
    seed += `INSERT INTO "User"(id,email,"fullName","emailVerifiedAt","passwordHash",role,"updatedAt","departmentId","adminAccessProfiles") VALUES ('${a.id}','${a.email}','Person ${a.id}',now(),'${hash}','${a.role}',now(),${a.dept ? "'" + a.dept + "'" : "NULL"},${profile});`
    if (a.dept)
      seed += `INSERT INTO "Employee"(id,"employeeId","fullName","departmentId","userId","updatedAt") VALUES ('e${a.id}','E${a.id}','Person ${a.id}','${a.dept}','${a.id}',now());`
    if (a.id.startsWith("h"))
      seed += `UPDATE "Department" SET "headId"='${a.id}' WHERE id='${a.dept}';`
  }
  seed += `INSERT INTO "Service"(id,name,slug,description,"updatedAt") VALUES ('qa-service','Synthetic','qa-service','Synthetic',now());
INSERT INTO "ServiceRequest"(id,"clientId","serviceId",title,"updatedAt") VALUES ('qa-one','c1','qa-service','Synthetic c1',now()),('qa-two','c2','qa-service','Synthetic c2',now());`
  if (lane === "workflow-lab" || populated)
    seed += `INSERT INTO "_ServiceDepartments" ("A","B") VALUES ('d1','qa-service');
INSERT INTO "ServiceRequest"(id,"clientId","serviceId",title,"updatedAt") SELECT 'series-'||n||'-'||client,client,'qa-service','Series '||n||' '||client,now() FROM generate_series(1,120) n CROSS JOIN (values('c1'),('c2')) AS clients(client);`
  if (lane === "matrix-lab")
    seed += `INSERT INTO "_ServiceDepartments" ("A","B") VALUES ('d1','qa-service');`
  if (populated) seed += readFileSync("scripts/sec01/populated.sql", "utf8")
  if (["contracts", "benchmark"].includes(lane))
    seed += readFileSync("scripts/sec01/fixture-access.sql", "utf8")
  if (lane === "relationships")
    seed += readFileSync("scripts/sec01/relationships.sql", "utf8")
  sql(seed + "COMMIT;")
  const snapshot = () =>
    createHash("sha256")
      .update(
        sql(
          'SELECT row_to_json(r) FROM "ServiceRequest" r ORDER BY id; SELECT row_to_json(e) FROM "Employee" e ORDER BY id; SELECT row_to_json(d) FROM "Department" d ORDER BY id; SELECT id,role,"isActive","departmentId","adminAccessProfiles" FROM "User" ORDER BY id',
        ),
      )
      .digest("hex")
  const before = snapshot()
  launch(
    "api",
    [
      "-e",
      "DATABASE_URL",
      "-e",
      "DIRECT_URL",
      "-e",
      "JWT_SECRET",
      "-e",
      "AUTH_EMAIL_ENABLED=false",
      "-e",
      "WEB_ORIGIN=http://127.0.0.1:5173",
    ],
    ["timeout", extended ? "880" : "180", "node", "dist/index.js"],
  )
  verify()
  assert.equal(
    node(
      "api",
      `const {Client}=require('pg');const c=new Client({connectionString:process.env.DATABASE_URL});c.connect().then(()=>c.query("select current_database(),current_user,run from sec_marker")).then(r=>console.log(Object.values(r.rows[0]).join('|'))).finally(()=>c.end())`,
    ),
    "sec01|qa_app|" + id,
  )
  const ready = (port) =>
    `(async()=>{for(let i=0;i<20;i++){try{const r=await fetch("http://127.0.0.1:${port}/api/ready",{redirect:"error",signal:AbortSignal.timeout(2000)});if(r.ok&&(await r.json()).status==="ok")return console.log("ready")}catch{}await new Promise(r=>setTimeout(r,500))}process.exit(1)})()`
  assert.equal(node("api", ready(3001)), "ready")
  const login = JSON.stringify({
    email: actors[0].email,
    password: actors[0].password,
  })
  assert.equal(
    node(
      "api",
      `fetch("http://127.0.0.1:3001/api/auth/login",{method:"POST",redirect:"error",headers:{"content-type":"application/json"},body:JSON.stringify(${login})}).then(r=>console.log(r.status))`,
    ),
    "200",
  )
  const attest = () => {
    assert.equal(identity(), cluster)
    assert.equal(
      sql(
        `select run from sec_marker where exists(select 1 from pg_stat_activity where usename='qa_app' and datname='sec01' and application_name='${id}') and exists(select 1 from "Session" where "userId"='c1')`,
      ),
      id,
    )
    assert.equal(snapshot(), before)
    assert.equal(sql("select count(*) > 0 from pg_stat_statements"), "t")
    return true
  }
  attest()
  console.log("verified Express session and protected state", before)
  volume = d(
    "volume",
    "create",
    "--label",
    label,
    "--driver",
    "local",
    "--opt",
    "type=tmpfs",
    "--opt",
    "device=tmpfs",
    "--opt",
    "o=size=1m,mode=1777",
    id,
  )
  assert.equal(volume, id)
  const mount = "type=volume,source=" + volume + ",target=/handoff"
  launch(
    "web",
    ["--mount", mount],
    ["timeout", extended ? "860" : "150", "node", "apps/web/server.js"],
  )
  verify()
  assert.equal(node("web", ready(5173)), "ready")
  launch(
    "observer",
    ["--init", "--mount", mount + ",readonly", "--cap-drop", "ALL"],
    ["sleep", extended ? "840" : "120"],
  )
  const transport = readFileSync("scripts/sec01/transport.cjs", "utf8").trim()
  for (const lane of ["web", "observer"]) {
    invoke(
      ["exec", "-i", members[lane], "node", "-"],
      "require('fs').writeFileSync('/tmp/transport.cjs'," +
        JSON.stringify(transport) +
        ")",
    )
    d("exec", "-d", members[lane], "node", "/tmp/transport.cjs", lane)
  }
  await sleep(600)
  const probe = (name, ports) =>
    JSON.parse(
      node(
        name,
        `const net=require('net'); Promise.all(${JSON.stringify(ports)}.map(port=>new Promise((resolve,reject)=>{const s=net.connect({host:"127.0.0.1",port},()=>{s.destroy();resolve(true)});s.setTimeout(2000,()=>{s.destroy();reject()});s.on("error",e=>e.code==="ECONNREFUSED"?resolve(false):reject())}))).then(x=>console.log(JSON.stringify(x)))`,
      ),
    )
  function traffic(name) {
    const lines = d("exec", members[name], "cat", "/proc/net/dev")
      .split("\n")
      .slice(2)
    const counts = {}
    for (const line of lines) {
      const [iface, columns] = line.trim().split(":")
      if (iface === "lo") continue
      const parts = columns.trim().split(/\s+/)
      counts[iface] = [Number(parts[0]), Number(parts[8])]
    }
    return counts
  }
  function boundaries() {
    assert.deepEqual(traffic("observer"), {})
    assert.equal(
      d("exec", members.observer, "ls", "-A", "/handoff"),
      "web.sock",
    )
    assert.equal(
      d("exec", members.observer, "readlink", "/proc/self/ns/net") ===
        d("exec", members.web, "readlink", "/proc/self/ns/net"),
      false,
    )
    const vol = inspect("volume", volume)
    assert(vol.Labels["converyn.run"] === id && vol.Options.type === "tmpfs")
    const ports = [5173, 3001, 5432, 12375, 18080, 18443]
    assert.deepEqual(probe("web", ports), [true, true, true, true, true, false])
    assert.deepEqual(probe("observer", ports), [
      true,
      false,
      false,
      false,
      false,
      true,
    ])
    assert.equal(
      d("exec", members.observer, "cat", "/proc/net/route").split("\n").length,
      1,
    )
    for (const key of [members.observer, members.web, members.api]) {
      d(
        "exec",
        key,
        "sh",
        "-c",
        "test ! -e /var/run/docker.sock && test ! -e /run/docker.sock",
      )
    }
    assert.equal(node("observer", ready(5173)), "ready")
    console.log("isolated observer and loopback witnesses verified")
  }
  function liveChecks() {
    source()
    verify()
    boundaries()
    assert.equal(Object.keys(members).length, 4)
    assert.equal(
      inspect("container", members.api).Config.Env.includes(
        "AUTH_EMAIL_ENABLED=false",
      ),
      true,
    )
    assert.equal(
      inspect("container", members.db).HostConfig.Dns.join(","),
      "127.0.0.1",
    )
    assert.equal(sql('select count(*) from "User" where "isActive"'), "9")
    return attest()
  }
  const baseline = traffic("web")
  assert.equal(Object.keys(baseline).length, 1)
  const scope = {
    revision: git("rev-parse", "HEAD"),
    action: lane,
    origin: "http://127.0.0.1:5173",
    api: "http://127.0.0.1:3001",
    actors: actors.length,
    departments: Number(sql('select count(*) from "Department"')),
    employees: Number(sql('select count(*) from "Employee"')),
    liveChecks: liveChecks(),
  }
  for (const k of Object.keys(scope))
    assert.throws(() => admitReadiness({ ...scope, [k]: null }))
  assert.throws(() => admitReadiness({ ...scope, action: "scan" }))
  assert.throws(() =>
    admitReadiness({ ...scope, origin: "http://127.0.0.1:5174" }),
  )
  admitReadiness(scope)
  console.log(lane, "admitted, 10 invalid scopes denied")
  if (populated)
    await (
      await import("./closure.mjs")
    ).run({ node, sql, actors, liveChecks, lane, d, members, verify })
  if (qa) {
    await (
      await import("../qa/ready.mjs")
    ).run({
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
    })
  } else if (populated && lane !== "populated-ui") {
    liveChecks()
  } else if (extended) {
    const helper = readFileSync("scripts/sec01/frontend.cjs", "utf8")
    for (const [path, who] of [
      ["/login", null],
      ["/dashboard", "c1"],
      ["/service-requests", "c1"],
      ["/settings", "c1"],
      ["/staff-workload", "h1"],
      ["/request-inbox", "h1"],
      ["/attendance/check-ins", "s1"],
      ["/module/payroll/runs", "m2"],
      ["/module", "s1"],
      ["/module", "r1"],
    ]) {
      if (
        populated &&
        ![
          "/staff-workload",
          "/request-inbox",
          "/attendance/check-ins",
        ].includes(path)
      )
        continue
      if (attendanceOnly && path !== "/attendance/check-ins") continue
      liveChecks()
      if (
        resume &&
        ["/login", "/dashboard", "/service-requests"].includes(path)
      )
        continue
      for (const profile of ["desktop", "mobile"]) {
        if (resume && path === "/settings" && profile === "desktop") continue
        for (
          let iteration = third ? 3 : 1;
          iteration <= (third ? 3 : 2);
          iteration++
        ) {
          verify()
          const actor = actors.find((a) => a.id === who) ?? null
          assert.equal(actor?.id ?? null, who)
          const code =
            helper +
            "\nmodule.exports.run(" +
            [actor, path, profile].map((x) => JSON.stringify(x)).join(",") +
            ").catch(e=>{console.log(JSON.stringify({status:'error',type:e.name,code:e.code??null}))})"
          const value = JSON.parse(node("observer", code))
          assert.notEqual(value.code, "SCOPE")
          console.log(
            "AUDIT",
            JSON.stringify({ path, who, profile, iteration, ...value }),
          )
          assert.equal(value.status, undefined, "Unverified frontend sample")
          assert(
            value.metrics.length === 5 && value.metrics.every(Number.isFinite),
          )
          await sleep(1000)
        }
      }
    }
  } else if (lane === "matrix-lab") {
    const matrix = node(
      "observer",
      readFileSync("scripts/sec01/matrix.cjs", "utf8") +
        "\nmodule.exports.run(" +
        JSON.stringify(actors) +
        ").catch(()=>process.exitCode=1)",
    )
    console.log(matrix)
    liveChecks()
    assert.equal(sql('select count(distinct "userId") from "Session"'), "9")
    const dbReady = () =>
      node(
        "observer",
        `fetch("http://127.0.0.1:5173/api/db-check",{redirect:"error",signal:AbortSignal.timeout(6000)}).then(async r=>console.log(r.status,(await r.json()).status))`,
      )
    const expectDb = (stage, expected) => {
      const actual = dbReady()
      console.log(stage, actual)
      assert.equal(actual, expected)
    }
    expectDb("initial DB", "200 ok")
    assert.equal(identity(), cluster)
    try {
      sql("ALTER ROLE qa_app NOLOGIN")
      for (
        let i = 0;
        i < 16 &&
        Number(
          sql("select count(*) from pg_stat_activity where usename='qa_app'"),
        ) > 0;
        i++
      )
        await sleep(1000)
      if (
        sql("select count(*) from pg_stat_activity where usename='qa_app'") ===
        "0"
      )
        expectDb("unavailable DB", "503 unavailable")
      else throw Error("DB interruption not observed, pool still active")
    } finally {
      assert.equal(identity(), cluster)
      sql("ALTER ROLE qa_app LOGIN")
    }
    expectDb("restored DB", "200 ok")
    assert.equal(node("observer", ready(5173)), "ready")
    assert.equal(
      node(
        "api",
        `fetch("http://127.0.0.1:3001/api/auth/login",{method:"POST",redirect:"error",headers:{"content-type":"application/json"},body:JSON.stringify(${login})}).then(r=>console.log(r.status))`,
      ),
      "200",
    )
    const results = matrix.split("\n").map((l) => JSON.parse(l.slice(7)))
    assert.equal(results.length, 10)
    assert(
      results.every(
        ({ results: cells }) =>
          cells.length === 8 &&
          cells.every(
            ([expected, actual, fields]) =>
              expected === actual && fields === true,
          ),
      ),
    )
    console.log(
      "matrix assertions passed",
      results.flatMap((r) => r.results).filter((r) => r[2]).length,
    )
  } else if (lane === "workflow-lab") {
    const sessions = () =>
      sql("select count(*) from pg_stat_activity where usename='qa_app'")
    const worker = spawn(
      "docker",
      [
        "--context",
        "desktop-linux",
        "exec",
        "-i",
        members.observer,
        "node",
        "-",
      ],
      { env, stdio: ["pipe", "pipe", "ignore"], timeout: 42000 },
    )
    let output = ""
    worker.stdout.on("data", (buf) => {
      output += buf
    })
    const finished = new Promise((resolve) => worker.on("close", resolve))
    worker.stdin.end(
      readFileSync("scripts/sec01/workflows.cjs", "utf8") +
        "\nmodule.exports.run(" +
        JSON.stringify(actors) +
        ").catch(()=>process.exitCode=1)",
    )
    for (let i = 0; i < 5; i++) {
      await sleep(1600)
      if (worker.exitCode !== null) break
      console.log(
        "stats api db web",
        d(
          "stats",
          "--no-stream",
          "--format",
          "{{.CPUPerc}} {{.MemUsage}}",
          members.api,
          members.db,
          members.web,
        ),
        "pool",
        sessions(),
      )
    }
    const code = await finished
    console.log("workflow output", output)
    assert.equal(code, 0)
    const readings = output
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
    assert.equal(
      readings.filter((r) => r.status === 200 && r.times?.length === 8).length,
      8,
    )
    assert.equal(
      readings.filter((r) => r.fields === true && r.expected === r.actual)
        .length,
      2,
    )
    liveChecks()
    console.log(
      "stats calls",
      sql(
        "SELECT coalesce(sum(calls),0),round(sum(total_exec_time)::numeric,3) FROM pg_stat_statements WHERE userid='qa_app'::regrole",
      ),
    )
    const queries = [
      [
        "client",
        `SELECT id FROM "ServiceRequest" WHERE "clientId"='c1' ORDER BY "createdAt" DESC,id DESC LIMIT 10 OFFSET 10`,
      ],
      [
        "department",
        `SELECT id FROM "Employee" WHERE "departmentId"='d1' AND status='ACTIVE'`,
      ],
      [
        "attendance",
        `SELECT count(*) FROM "AttendanceWorkday" WHERE "employeeId"='es1'`,
      ],
      ["payroll", `SELECT sum("netAmount") FROM "PayrollRunItem"`],
      ["billing", `SELECT sum(total) FROM "Invoice" WHERE "clientId"='c1'`],
    ]
    sql('ANALYZE "ServiceRequest"; ANALYZE "Employee"')
    for (const [name, query] of queries) {
      const plan = JSON.parse(
        sql("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) " + query),
      )[0]
      const flatten = (p) => [
        [p["Node Type"], p["Actual Rows"], p["Index Name"] ?? null],
        ...(p.Plans ?? []).flatMap(flatten),
      ]
      console.log(
        "plan",
        name,
        JSON.stringify({
          ms: plan["Execution Time"],
          planning: plan["Planning Time"],
          hits: plan.Plan["Shared Hit Blocks"],
          nodes: flatten(plan.Plan),
        }),
      )
    }
    console.log(
      "indexes",
      sql(
        `select string_agg(indexname,',') from pg_indexes where tablename IN ('ServiceRequest','Employee','AttendanceWorkday','Invoice') and (indexdef like '%clientId%' or indexdef like '%employeeId%' or indexdef like '%departmentId%')`,
      ),
    )
    console.log(
      node(
        "api",
        readFileSync("scripts/sec01/transactions.cjs", "utf8") +
          "\nmodule.exports.run()",
      ),
    )
    attest()
    const access = node(
      "observer",
      `fetch("http://127.0.0.1:5173/api/auth/login",{method:'POST',redirect:"error",headers:{"content-type":"application/json"},body:JSON.stringify(${login})}).then(r=>r.json()).then(j=>console.log(j.token))`,
    )
    assert(access.split(".").length === 3)
    const checkSession = () =>
      node(
        "observer",
        `fetch("http://127.0.0.1:5173/api/auth/me",{redirect:"error",signal:AbortSignal.timeout(3000),headers:{Authorization:"Bearer "+${JSON.stringify(access)}}}).then(async r=>console.log(r.status,r.ok?(await r.json()).user.id:"offline"))`,
      )
    assert.equal(checkSession(), "200 c1")
    liveChecks()
    const count = sql('select count(*) from "Session"')
    d("stop", "-t", "6", members.api)
    assert(!inspect("container", members.api).State.Running)
    const outage = checkSession()
    console.log("outage", outage)
    const restart = Date.now()
    d("start", members.api)
    assert.equal(node("observer", ready(5173)), "ready")
    console.log("recovery ms", Date.now() - restart)
    assert.equal(checkSession(), "200 c1")
    assert.equal(sql('select count(*) from "Session"'), count)
    assert.match(outage, /^5[0-9][0-9] offline$/)
    console.log("session survived, record count stable")
  } else {
    console.log(
      node(
        "observer",
        readFileSync("scripts/sec01/browser.cjs", "utf8") +
          "\nmodule.exports.run(" +
          JSON.stringify([null, ...actors]) +
          ").catch(()=>process.exitCode=1)",
      ),
    )
    assert.equal(
      sql(
        'select count(distinct "userId") from "Session" where "expiresAt">now()',
      ),
      "8",
    )
    assert.equal(sql(`select count(*) from "Session" where "userId"='c2'`), "0")
    console.log("logout independently verified")
    liveChecks()
    const k6 =
      "sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276"
    assert.equal(inspect("image", k6).Id, k6)
    const samples = invoke(
      [
        "run",
        "--rm",
        "-i",
        "--label",
        label,
        "--name",
        id + "-health",
        "--network",
        "container:" + members.observer,
        "--pull=never",
        "--cpus",
        "1",
        "--memory",
        "512m",
        "--cap-drop",
        "ALL",
        "--pids-limit",
        "128",
        k6,
        "run",
        "--quiet",
        "--no-usage-report",
        "-",
      ],
      `
import http from "k6/http"
import exec from "k6/execution"
import {sleep} from "k6"
export const options={scenarios:{health:{executor:"shared-iterations",iterations:5,vus:1,maxDuration:"12s",gracefulStop:"0s"}},thresholds:{http_reqs:["count==5"]}}

export default function(){
 const response=http.get("http://127.0.0.1:5173/api/health",{redirects:0,timeout:"1s"})
 if(response.status!==200||response.json("status")!=="ok")exec.test.abort("health")
 sleep(1)
}
export function handleSummary(data){return {stdout:JSON.stringify({count:data.metrics.http_reqs.values.count,ms:data.metrics.http_req_duration.values})}}
`,
    )
    const summary = JSON.parse(samples)
    assert.equal(summary.count, 5)
    console.log(
      "health",
      summary.count,
      summary.ms.min,
      summary.ms.med,
      summary.ms.max,
    )
    liveChecks()
    sql(
      "CREATE TABLE qa_counter(n integer not null); INSERT INTO qa_counter VALUES (0); GRANT SELECT,UPDATE ON qa_counter TO qa_app",
    )
    const result = node(
      "api",
      `
const {Client}=require("pg")
const assert=require("node:assert/strict")
async function run(){
 const pair=[0,1].map(()=>new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:2000}))
 const [a,b]=pair
 await Promise.all(pair.map(c=>c.connect()))
 try{
 const t=performance.now()
 await Promise.all(pair.map(c=>c.query("BEGIN; SET LOCAL lock_timeout='1s'; SET LOCAL statement_timeout='3s'")))
 await a.query("UPDATE qa_counter SET n=n+10")
 const pending=b.query("UPDATE qa_counter SET n=n+1 RETURNING n")
 const locked=await a.query("SELECT pg_blocking_pids($1::int) @> ARRAY[pg_backend_pid()] AS blocked",[b.processID])
 let wait=locked.rows[0].blocked
 for(let i=0;!wait&&i<10;i++){
 await new Promise(resolve=>setTimeout(resolve,10))
 wait=(await a.query("SELECT pg_blocking_pids($1::int) @> ARRAY[pg_backend_pid()] AS blocked",[b.processID])).rows[0].blocked
 }
 await a.query("ROLLBACK")
 assert.equal((await pending).rows[0].n,1)
 assert(wait)
 await b.query("COMMIT")
 console.log("lock observed, rollback then commit ms",performance.now()-t)
 }finally{await Promise.all(pair.map(c=>c.end()))}
}
run()`,
    )
    assert.equal(sql("SELECT n FROM qa_counter"), "1")
    console.log(result, "independent counter 1")
  }
  liveChecks()
  assert.deepEqual(traffic("web"), baseline)
  console.log("non-loopback counters unchanged", JSON.stringify(baseline))
  for (const name of ["api", "web"]) {
    const result = spawnSync(
      "docker",
      ["--context", "desktop-linux", "logs", members[name]],
      { encoding: "utf8", timeout: 5000, maxBuffer: 1000000 },
    )
    assert.equal(result.status, 0)
    const logs = result.stdout + result.stderr
    assert(
      !/api\.xendit|supabase\.|api\.resend|api\.openai|ipapi\.co|ENETUNREACH|EAI_AGAIN|Unable to (purge|process local billing|reconcile project|complete elapsed)/i.test(
        logs,
      ),
    )
  }
  console.log("PASS", Date.now() - started)
} finally {
  for (const [name, key] of Object.entries(members).reverse()) {
    const c = inspect("container", key)
    assert(
      c.Config.Labels["converyn.run"] === id &&
        c.Name === "/" + id + "-" + name,
    )
    d("rm", "-fv", key)
  }
  if (volume && inspect("volume", volume).Labels["converyn.run"] === id)
    d("volume", "rm", volume)
  if (net && inspect("network", net).Labels["converyn.run"] === id)
    d("network", "rm", net)
  for (const kind of ["container", "network", "volume"])
    assert.equal(
      d(
        kind,
        "ls",
        kind === "container" ? "-aq" : "-q",
        "--filter",
        "label=" + label,
      ),
      "",
    )
  console.log("owned resources absent", id)
}
