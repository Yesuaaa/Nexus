ALTER TABLE "PayrollXenditWebhookEvent"
  ALTER COLUMN "attemptId" DROP NOT NULL,
  ADD COLUMN "evidence" JSONB,
  ADD COLUMN "processingState" TEXT NOT NULL DEFAULT 'PROCESSED',
  ADD COLUMN "nextProcessAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "payroll_webhook_processing_due"
  ON "PayrollXenditWebhookEvent" ("nextProcessAt", id)
  WHERE "processingState" = 'PENDING';

CREATE OR REPLACE FUNCTION payroll_xendit_webhook_event_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Payroll webhook evidence is immutable';
  END IF;
  IF ROW(OLD.id, OLD.event, OLD."providerUpdatedAt", OLD."observedAt", OLD.evidence)
    IS DISTINCT FROM ROW(NEW.id, NEW.event, NEW."providerUpdatedAt", NEW."observedAt", NEW.evidence)
    OR OLD."processingState" <> 'PENDING'
    OR (OLD."attemptId" IS NOT NULL AND OLD."attemptId" IS DISTINCT FROM NEW."attemptId")
  THEN
    RAISE EXCEPTION 'Payroll webhook evidence is immutable';
  END IF;
  RETURN NEW;
END;
$$;
