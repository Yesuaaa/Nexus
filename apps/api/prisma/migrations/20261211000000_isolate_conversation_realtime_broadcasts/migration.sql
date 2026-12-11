BEGIN;

-- Use the trigger owners' Realtime access without granting the API role access
-- to the Realtime schema. These private broadcasts only invalidate cached data.
-- A missing or failing provider must not roll back an application write.
-- Check the source relation before using elevated privileges.

CREATE OR REPLACE FUNCTION public.notify_internal_conversation_message() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_RELID <> 'public."InternalMessage"'::regclass THEN
    RETURN NULL;
  END IF;

  BEGIN
    IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
      EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
        USING '{}'::jsonb, 'messages-changed', 'internal-conversation:' || NEW."conversationId", true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Conversation notification failed (%): %', SQLSTATE, TG_NAME;
  END;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_internal_conversation_updated_message() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_RELID <> 'public."InternalMessage"'::regclass THEN
    RETURN NULL;
  END IF;

  BEGIN
    IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
      EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
        USING '{}'::jsonb, 'messages-changed', 'internal-conversation:' || OLD."conversationId", true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Conversation notification failed (%): %', SQLSTATE, TG_NAME;
  END;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_inquiry_message() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  message_row public."InquiryMessage";
BEGIN
  IF TG_RELID <> 'public."InquiryMessage"'::regclass THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN message_row := OLD;
  ELSE message_row := NEW;
  END IF;
  BEGIN
    IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
      EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
        USING '{}'::jsonb, 'messages-changed',
              'inquiry-conversation:' || message_row."conversationId", true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Conversation notification failed (%): %', SQLSTATE, TG_NAME;
  END;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_project_chat_message() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  message_row public."ProjectMessage";
BEGIN
  IF TG_RELID <> 'public."ProjectMessage"'::regclass THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN message_row := OLD;
  ELSE message_row := NEW;
  END IF;
  BEGIN
    IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
      EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
        USING '{}'::jsonb, CASE WHEN message_row."clientVisible" THEN 'messages-changed' ELSE 'staff-messages-changed' END,
              'project-conversation:' || message_row."projectId", true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Conversation notification failed (%): %', SQLSTATE, TG_NAME;
  END;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_request_conversation() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE topic_id TEXT;
BEGIN
  IF TG_RELID NOT IN ('public."ServiceRequestMessage"'::regclass, 'public."ConversationMeeting"'::regclass) THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN
    topic_id := OLD."conversationId";
  ELSE
    topic_id := NEW."conversationId";
  END IF;
  BEGIN
    IF topic_id IS NOT NULL
       AND to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
      EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
        USING '{}'::jsonb, 'messages-changed', 'request-conversation:' || topic_id, true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Conversation notification failed (%): %', SQLSTATE, TG_NAME;
  END;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_request_workflow_event() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE topic_id TEXT;
BEGIN
  IF TG_RELID <> 'public."WorkflowEvent"'::regclass THEN
    RETURN NULL;
  END IF;

  SELECT request_row."conversationId" INTO topic_id
  FROM public."ServiceRequest" AS request_row
  WHERE request_row."id" = NEW."requestId";
  BEGIN
    IF topic_id IS NOT NULL
       AND to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
      EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
        USING '{}'::jsonb, 'messages-changed', 'request-conversation:' || topic_id, true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Conversation notification failed (%): %', SQLSTATE, TG_NAME;
  END;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_request_conversation_booking() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_RELID <> 'public."ServiceRequest"'::regclass THEN
    RETURN NULL;
  END IF;

  BEGIN
    IF NEW."conversationId" IS NOT NULL
       AND (OLD."conversationId" IS DISTINCT FROM NEW."conversationId"
         OR OLD."status" IS DISTINCT FROM NEW."status")
       AND to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
      EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
        USING '{}'::jsonb, 'messages-changed', 'request-conversation:' || NEW."conversationId", true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Conversation notification failed (%): %', SQLSTATE, TG_NAME;
  END;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_inquiry_inbox() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  thread_id text;
  recipient text;
BEGIN
  IF TG_RELID NOT IN ('public."InquiryMessage"'::regclass, 'public."InquiryConversationRead"'::regclass) THEN
    RETURN NULL;
  END IF;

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

CREATE OR REPLACE FUNCTION public.notify_inquiry_assignment_added() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  recipient text;
BEGIN
  IF TG_RELID <> 'public."_ServiceDepartments"'::regclass THEN
    RETURN NULL;
  END IF;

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

CREATE OR REPLACE FUNCTION public.notify_conversation_access_change() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  affected_user text;
BEGIN
  IF TG_RELID NOT IN (
    'public."User"'::regclass,
    'public."Session"'::regclass,
    'public."Employee"'::regclass,
    'public."ProjectStaff"'::regclass,
    'public."Department"'::regclass,
    'public."_ServiceDepartments"'::regclass
  ) THEN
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

REVOKE EXECUTE ON FUNCTION
  public.notify_internal_conversation_message(),
  public.notify_internal_conversation_updated_message(),
  public.notify_inquiry_message(),
  public.notify_project_chat_message(),
  public.notify_request_conversation(),
  public.notify_request_workflow_event(),
  public.notify_request_conversation_booking(),
  public.notify_inquiry_inbox(),
  public.notify_inquiry_assignment_added(),
  public.notify_conversation_access_change()
FROM PUBLIC;

-- Supabase installations can grant these roles EXECUTE via default privileges.
DO $$
DECLARE
  api_role name;
BEGIN
  FOR api_role IN
    SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION
        public.notify_internal_conversation_message(),
        public.notify_internal_conversation_updated_message(),
        public.notify_inquiry_message(),
        public.notify_project_chat_message(),
        public.notify_request_conversation(),
        public.notify_request_workflow_event(),
        public.notify_request_conversation_booking(),
        public.notify_inquiry_inbox(),
        public.notify_inquiry_assignment_added(),
        public.notify_conversation_access_change()
       FROM %I',
      api_role
    );
  END LOOP;
END;
$$;

COMMIT;
