CREATE FUNCTION notify_conversation_access_change() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  affected_user text;
BEGIN
  IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NULL THEN
    RETURN NULL;
  END IF;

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
      EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
        USING '{}'::jsonb, 'messages-changed',
              'conversation-access:' || affected_user, true;
    EXCEPTION WHEN OTHERS THEN
      -- Access changes must still commit if the notification fails.
      RAISE WARNING 'Conversation access notification failed (%)', SQLSTATE;
    END;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER conversation_access_user_changed
AFTER UPDATE OF "isActive", "role", "accountDeletedAt" ON "User"
FOR EACH ROW WHEN (
  OLD."isActive" IS DISTINCT FROM NEW."isActive"
  OR OLD."role" IS DISTINCT FROM NEW."role"
  OR OLD."accountDeletedAt" IS DISTINCT FROM NEW."accountDeletedAt"
) EXECUTE FUNCTION notify_conversation_access_change();

CREATE TRIGGER conversation_access_session_removed
AFTER DELETE ON "Session"
FOR EACH ROW EXECUTE FUNCTION notify_conversation_access_change();

CREATE TRIGGER conversation_access_employee_changed
AFTER UPDATE OF "status", "userId" ON "Employee"
FOR EACH ROW WHEN (
  OLD."status" IS DISTINCT FROM NEW."status"
  OR OLD."userId" IS DISTINCT FROM NEW."userId"
) EXECUTE FUNCTION notify_conversation_access_change();

CREATE TRIGGER conversation_access_project_staff_removed
AFTER DELETE ON "ProjectStaff"
FOR EACH ROW EXECUTE FUNCTION notify_conversation_access_change();

CREATE TRIGGER conversation_access_project_staff_changed
AFTER UPDATE OF "projectId", "employeeId" ON "ProjectStaff"
FOR EACH ROW WHEN (
  OLD."projectId" IS DISTINCT FROM NEW."projectId"
  OR OLD."employeeId" IS DISTINCT FROM NEW."employeeId"
) EXECUTE FUNCTION notify_conversation_access_change();

CREATE TRIGGER conversation_access_head_changed
AFTER UPDATE OF "headId" ON "Department"
FOR EACH ROW WHEN (OLD."headId" IS DISTINCT FROM NEW."headId")
EXECUTE FUNCTION notify_conversation_access_change();

CREATE TRIGGER conversation_access_department_removed
AFTER DELETE ON "Department"
FOR EACH ROW EXECUTE FUNCTION notify_conversation_access_change();

CREATE TRIGGER conversation_access_service_department_removed
AFTER DELETE ON "_ServiceDepartments"
FOR EACH ROW EXECUTE FUNCTION notify_conversation_access_change();
