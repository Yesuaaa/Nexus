ALTER TABLE "RequestConversation"
  ADD COLUMN "clientReadMessageId" TEXT,
  ADD COLUMN "managerReadMessageId" TEXT;

ALTER TABLE "InternalConversationParticipant"
  ADD COLUMN "readMessageId" TEXT;

ALTER TABLE "ProjectConversationRead"
  ADD COLUMN "readMessageId" TEXT;
