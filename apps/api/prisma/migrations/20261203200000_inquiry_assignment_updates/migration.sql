CREATE FUNCTION notify_inquiry_assignment_added() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
DECLARE
  recipient text;
BEGIN
  IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT d."headId" INTO recipient
  FROM public."Department" d
  JOIN public."User" u ON u.id = d."headId"
  WHERE d.id = NEW."A" AND u."isActive"
    AND u."accountDeletedAt" IS NULL AND u.role = 'STAFF';
  IF recipient IS NOT NULL THEN
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb, 'messages-changed', 'inquiry-inbox:' || recipient, true;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Inquiry assignment notification failed (%)', SQLSTATE;
  RETURN NULL;
END;
$$;

CREATE TRIGGER inquiry_assignment_added
AFTER INSERT ON "_ServiceDepartments"
FOR EACH ROW EXECUTE FUNCTION notify_inquiry_assignment_added();
