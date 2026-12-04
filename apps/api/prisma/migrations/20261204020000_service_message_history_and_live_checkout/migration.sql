ALTER TABLE "RequestConversation"
ADD COLUMN "messageHistoryVersion" INTEGER NOT NULL DEFAULT 0;

-- All Xendit sessions created before live checkout were sandbox sessions.
UPDATE "WorkflowPayment"
SET "isTest" = true
WHERE "xenditCheckoutId" IS NOT NULL;
