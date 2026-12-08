CREATE FUNCTION notify_inquiry_inbox() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
DECLARE
  thread_id text;
  recipient text;
BEGIN
  IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NULL THEN
    RETURN NULL;
  END IF;
  IF TG_TABLE_NAME = 'InquiryConversationRead' THEN
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb, 'messages-changed', 'inquiry-inbox:' || NEW."userId", true;
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN thread_id := OLD."conversationId";
  ELSE thread_id := NEW."conversationId";
  END IF;

  FOR recipient IN
    SELECT c."clientId" FROM public."InquiryConversation" c WHERE c.id = thread_id
    UNION
    SELECT d."headId"
    FROM public."InquiryConversation" c
    JOIN public."_ServiceDepartments" a ON a."B" = c."serviceId"
    JOIN public."Department" d ON d.id = a."A"
    JOIN public."User" u ON u.id = d."headId"
    WHERE c.id = thread_id AND u."isActive"
      AND u."accountDeletedAt" IS NULL AND u.role = 'STAFF'
  LOOP
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb, 'messages-changed', 'inquiry-inbox:' || recipient, true;
  END LOOP;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Inquiry inbox notification failed (%)', SQLSTATE;
  RETURN NULL;
END;
$$;

CREATE TRIGGER inquiry_inbox_message_changed
AFTER INSERT OR UPDATE OR DELETE ON "InquiryMessage"
FOR EACH ROW EXECUTE FUNCTION notify_inquiry_inbox();

CREATE TRIGGER inquiry_inbox_read_changed
AFTER INSERT OR UPDATE OF "readAt" ON "InquiryConversationRead"
FOR EACH ROW EXECUTE FUNCTION notify_inquiry_inbox();
