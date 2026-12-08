ALTER TABLE "InquiryMessage" ADD COLUMN "originalReplyId" TEXT;
UPDATE "InquiryMessage" SET "originalReplyId" = "replyToId" WHERE "replyToId" IS NOT NULL;
