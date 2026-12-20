module.exports.run = async function run() {
  const { Client } = await import("pg")
  const assert = (await import("node:assert/strict")).default
  const pair = [0, 1].map(
    () =>
      new Client({
        connectionString: process.env.DATABASE_URL,
        connectionTimeoutMillis: 1500,
      }),
  )
  const [a, b] = pair
  await Promise.all(pair.map((c) => c.connect()))
  try {
    const start = performance.now()
    await Promise.all(
      pair.map((c) =>
        c.query(
          "BEGIN; SET LOCAL lock_timeout='1s'; SET LOCAL statement_timeout='3s'",
        ),
      ),
    )
    await a.query(
      "UPDATE \"ServiceRequest\" SET title='Pending rollback' WHERE id='qa-one'",
    )
    const wait = b.query(
      "SELECT title FROM \"ServiceRequest\" WHERE id='qa-one' FOR UPDATE",
    )
    let blocked = false
    for (let n = 0; n < 10 && !blocked; n++) {
      blocked = (
        await a.query(
          "SELECT pg_backend_pid()=ANY(pg_blocking_pids($1::int)) AS locked",
          [b.processID],
        )
      ).rows[0].locked
      if (!blocked) await new Promise((resolve) => setTimeout(resolve, 10))
    }
    await a.query("ROLLBACK")
    assert.equal((await wait).rows[0].title, "Synthetic c1")
    assert(blocked)
    await b.query("COMMIT")
    console.log("request lock and rollback ms", performance.now() - start)
  } finally {
    await Promise.all(pair.map((c) => c.end()))
  }
}
