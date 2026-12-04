ALTER TABLE "ConversationMeeting" ADD COLUMN "senderId" TEXT;

ALTER TABLE "ConversationMeeting"
  ADD CONSTRAINT "ConversationMeeting_senderId_fkey"
  FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
