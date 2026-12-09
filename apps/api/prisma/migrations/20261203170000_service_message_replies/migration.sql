ALTER TABLE "ServiceRequestMessage" ADD COLUMN "replyToId" TEXT;

CREATE INDEX "ServiceRequestMessage_replyToId_idx" ON "ServiceRequestMessage"("replyToId");

ALTER TABLE "ServiceRequestMessage" ADD CONSTRAINT "ServiceRequestMessage_replyToId_fkey"
  FOREIGN KEY ("replyToId") REFERENCES "ServiceRequestMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
