-- CreateTable
CREATE TABLE "InquiryConversation" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InquiryConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InquiryMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "clientMessageId" VARCHAR(36) NOT NULL,
    "body" VARCHAR(4000) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InquiryMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InquiryConversationRead" (
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InquiryConversationRead_pkey" PRIMARY KEY ("conversationId","userId")
);

-- CreateIndex
CREATE INDEX "InquiryConversation_clientId_updatedAt_id_idx" ON "InquiryConversation"("clientId", "updatedAt", "id");

-- CreateIndex
CREATE INDEX "InquiryConversation_serviceId_updatedAt_id_idx" ON "InquiryConversation"("serviceId", "updatedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "InquiryConversation_clientId_serviceId_key" ON "InquiryConversation"("clientId", "serviceId");

-- CreateIndex
CREATE INDEX "InquiryMessage_conversationId_createdAt_id_idx" ON "InquiryMessage"("conversationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "InquiryMessage_senderId_idx" ON "InquiryMessage"("senderId");

-- CreateIndex
CREATE UNIQUE INDEX "InquiryMessage_conversationId_senderId_clientMessageId_key" ON "InquiryMessage"("conversationId", "senderId", "clientMessageId");

-- CreateIndex
CREATE INDEX "InquiryConversationRead_userId_idx" ON "InquiryConversationRead"("userId");

-- AddForeignKey
ALTER TABLE "InquiryConversation" ADD CONSTRAINT "InquiryConversation_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryConversation" ADD CONSTRAINT "InquiryConversation_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryMessage" ADD CONSTRAINT "InquiryMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "InquiryConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryMessage" ADD CONSTRAINT "InquiryMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryConversationRead" ADD CONSTRAINT "InquiryConversationRead_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "InquiryConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InquiryConversationRead" ADD CONSTRAINT "InquiryConversationRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "InquiryConversation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InquiryMessage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InquiryConversationRead" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "InquiryConversation", "InquiryMessage", "InquiryConversationRead" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "InquiryConversation", "InquiryMessage", "InquiryConversationRead" FROM authenticated;
  END IF;
END;
$$;

CREATE FUNCTION notify_inquiry_message() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb, 'messages-changed', 'inquiry-conversation:' || NEW."conversationId", true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER inquiry_message_broadcast
AFTER INSERT ON "InquiryMessage"
FOR EACH ROW EXECUTE FUNCTION notify_inquiry_message();
