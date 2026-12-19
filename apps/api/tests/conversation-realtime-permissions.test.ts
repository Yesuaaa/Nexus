import assert from "node:assert/strict"
import { test } from "node:test"
import { PGlite } from "@electric-sql/pglite"
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist"
import { applyMigrations, readMigration } from "./support/pglite-app.js"

test("restricted runtime writes commit with or without Realtime access for the trigger owner", async (t) => {
  const db = new PGlite({ extensions: { btree_gist } })
  t.after(() => db.close())
  const migration = "20261211000000_isolate_conversation_realtime_broadcasts"
  await applyMigrations(db, (name) => name < migration)
  await db.exec(`
    CREATE ROLE conversation_migration;
    CREATE ROLE conversation_runtime BYPASSRLS;
    CREATE ROLE authenticated;
    GRANT USAGE ON SCHEMA public TO conversation_migration, conversation_runtime;
    GRANT CREATE ON SCHEMA public TO conversation_migration;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public."InternalMessage" TO conversation_runtime;

    CREATE SCHEMA realtime;
    CREATE TABLE realtime.test_broadcasts (payload jsonb, event text, topic text, private boolean);
    CREATE FUNCTION realtime.send(jsonb, text, text, boolean) RETURNS void LANGUAGE sql AS $$
      INSERT INTO realtime.test_broadcasts VALUES ($1, $2, $3, $4);
    $$;
    GRANT USAGE ON SCHEMA realtime TO conversation_migration;
    GRANT INSERT ON realtime.test_broadcasts TO conversation_migration;
    ALTER FUNCTION public.notify_internal_conversation_message() OWNER TO conversation_migration;
    ALTER FUNCTION public.notify_internal_conversation_updated_message() OWNER TO conversation_migration;
    GRANT EXECUTE ON FUNCTION public.notify_internal_conversation_message() TO authenticated;

    INSERT INTO public."User" (id, email, "fullName", "passwordHash", role, "updatedAt")
    VALUES
      ('sender', 'sender@example.com', 'Sender', 'test-only', 'STAFF', now()),
      ('recipient', 'recipient@example.com', 'Recipient', 'test-only', 'ADMIN', now());
    INSERT INTO public."InternalConversation" (id, "participantKey", "participantOneId", "participantTwoId")
    VALUES ('test-thread', 'recipient:sender', 'recipient', 'sender');
  `)

  const insertMessage = `
    INSERT INTO public."InternalMessage" (id, "conversationId", "senderId", "clientMessageId", body)
    VALUES ('test-message', 'test-thread', 'sender', 'test-send', 'Private message')
  `
  const asRuntime = (statement: string) =>
    db.transaction(async (transaction) => {
      await transaction.exec("SET LOCAL ROLE conversation_runtime")
      await transaction.exec(statement)
    })
  await assert.rejects(asRuntime(insertMessage), {
    code: "42501",
    message: "permission denied for schema realtime",
  })

  await db.exec(await readMigration(migration))
  const privileges = await db.query(`
    SELECT
      has_schema_privilege('conversation_runtime', 'realtime', 'USAGE') AS realtime,
      has_function_privilege('conversation_runtime', 'public.notify_internal_conversation_message()', 'EXECUTE') AS runtime_execute,
      has_function_privilege('authenticated', 'public.notify_internal_conversation_message()', 'EXECUTE') AS authenticated_execute
  `)
  assert.deepEqual(privileges.rows, [
    { realtime: false, runtime_execute: false, authenticated_execute: false },
  ])

  await asRuntime(insertMessage)
  await asRuntime(
    `UPDATE public."InternalMessage" SET body = 'Edited' WHERE id = 'test-message'`,
  )
  await asRuntime(
    `DELETE FROM public."InternalMessage" WHERE id = 'test-message'`,
  )
  const event = {
    payload: {},
    event: "messages-changed",
    topic: "internal-conversation:test-thread",
    private: true,
  }
  const broadcasts = () => db.query("SELECT * FROM realtime.test_broadcasts")
  assert.deepEqual((await broadcasts()).rows, [event, event, event])

  await db.exec("REVOKE USAGE ON SCHEMA realtime FROM conversation_migration")
  await asRuntime(insertMessage)
  assert.deepEqual(
    (
      await db.query(
        `SELECT body FROM public."InternalMessage" WHERE id = 'test-message'`,
      )
    ).rows,
    [{ body: "Private message" }],
  )
  assert.deepEqual((await broadcasts()).rows, [event, event, event])
})
