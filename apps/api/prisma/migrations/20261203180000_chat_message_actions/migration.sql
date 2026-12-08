ALTER TABLE "InquiryMessage"
  ALTER COLUMN "body" DROP NOT NULL,
  ADD COLUMN "replyToId" TEXT,
  ADD COLUMN "editedAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD COLUMN "purgeAt" TIMESTAMP(3);
ALTER TABLE "InquiryMessage" ADD CONSTRAINT "InquiryMessage_replyToId_fkey"
  FOREIGN KEY ("replyToId") REFERENCES "InquiryMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "InquiryMessage_replyToId_idx" ON "InquiryMessage"("replyToId");
CREATE INDEX "InquiryMessage_purgeAt_idx" ON "InquiryMessage"("purgeAt");

ALTER TABLE "InternalMessage"
  ALTER COLUMN "body" DROP NOT NULL,
  ADD COLUMN "replyToId" TEXT;
ALTER TABLE "InternalMessage" ADD CONSTRAINT "InternalMessage_replyToId_fkey"
  FOREIGN KEY ("replyToId") REFERENCES "InternalMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "InternalMessage_replyToId_idx" ON "InternalMessage"("replyToId");

ALTER TABLE "ProjectMessage"
  ALTER COLUMN "body" DROP NOT NULL,
  ADD COLUMN "replyToId" TEXT,
  ADD COLUMN "editedAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD COLUMN "purgeAt" TIMESTAMP(3);
ALTER TABLE "ProjectMessage" ADD CONSTRAINT "ProjectMessage_replyToId_fkey"
  FOREIGN KEY ("replyToId") REFERENCES "ProjectMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "ProjectMessage_replyToId_idx" ON "ProjectMessage"("replyToId");
CREATE INDEX "ProjectMessage_purgeAt_idx" ON "ProjectMessage"("purgeAt");

CREATE TRIGGER internal_conversation_message_changed
AFTER UPDATE ON "InternalMessage"
FOR EACH ROW EXECUTE FUNCTION notify_internal_conversation_message();

DROP TRIGGER inquiry_message_broadcast ON "InquiryMessage";
CREATE TRIGGER inquiry_message_broadcast
AFTER INSERT OR UPDATE OR DELETE ON "InquiryMessage"
FOR EACH ROW EXECUTE FUNCTION notify_inquiry_message();

DROP TRIGGER project_chat_message_broadcast ON "ProjectMessage";
CREATE TRIGGER project_chat_message_broadcast
AFTER INSERT OR UPDATE OR DELETE ON "ProjectMessage"
FOR EACH ROW EXECUTE FUNCTION notify_project_chat_message();

CREATE OR REPLACE FUNCTION notify_inquiry_message() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  message_row "InquiryMessage";
BEGIN
  IF TG_OP = 'DELETE' THEN message_row := OLD;
  ELSE message_row := NEW;
  END IF;
  IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb, 'messages-changed',
            'inquiry-conversation:' || message_row."conversationId", true;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION notify_project_chat_message() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  message_row "ProjectMessage";
BEGIN
  IF TG_OP = 'DELETE' THEN message_row := OLD;
  ELSE message_row := NEW;
  END IF;
  IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb, CASE WHEN message_row."clientVisible" THEN 'messages-changed' ELSE 'staff-messages-changed' END,
            'project-conversation:' || message_row."projectId", true;
  END IF;
  RETURN NULL;
END;
$$;
