CREATE FUNCTION notify_project_chat_message() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW."clientVisible"
     AND to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb, 'messages-changed',
            'project-conversation:' || NEW."projectId", true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER project_chat_message_broadcast
AFTER INSERT ON "ProjectMessage"
FOR EACH ROW EXECUTE FUNCTION notify_project_chat_message();
