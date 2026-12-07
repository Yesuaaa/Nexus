CREATE OR REPLACE FUNCTION public.notify_conversation_access_change() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  affected_user text;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'User' THEN affected_user := OLD.id;
    WHEN 'Session' THEN affected_user := OLD."userId";
    WHEN 'Employee' THEN affected_user := OLD."userId";
    WHEN 'ProjectStaff' THEN
      SELECT "userId" INTO affected_user FROM public."Employee"
      WHERE id = OLD."employeeId";
    WHEN 'Department' THEN affected_user := OLD."headId";
    WHEN '_ServiceDepartments' THEN
      SELECT "headId" INTO affected_user FROM public."Department"
      WHERE id = OLD."A";
  END CASE;

  IF affected_user IS NOT NULL THEN
    BEGIN
      -- Looking up the function also requires USAGE on the Realtime schema.
      IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
        EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
          USING '{}'::jsonb, 'messages-changed',
                'conversation-access:' || affected_user, true;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Access changes must still commit if the notification fails.
      RAISE WARNING 'Conversation access notification failed (%)', SQLSTATE;
    END;
  END IF;
  RETURN NULL;
END;
$$;
