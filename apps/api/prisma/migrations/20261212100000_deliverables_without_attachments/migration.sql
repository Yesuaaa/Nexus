ALTER TABLE "ProjectMilestone" ADD COLUMN "recordSentAt" TIMESTAMP(3);
ALTER TABLE "ProjectDeliverableClientReview" ADD COLUMN "recordSentAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "ProjectDeliverableClientReview_record_version_key"
  ON "ProjectDeliverableClientReview"("milestoneId", "clientId", "recordSentAt");
