CREATE OR REPLACE FUNCTION notify_project_chat_message() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb,
            CASE WHEN NEW."clientVisible" THEN 'messages-changed'
                 ELSE 'staff-messages-changed' END,
            'project-conversation:' || NEW."projectId", true;
  END IF;
  RETURN NEW;
END;
$$;
