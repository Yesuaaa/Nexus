CREATE TABLE "PayrollXenditAttempt" (
  "id" UUID PRIMARY KEY,
  "payoutId" UUID NOT NULL REFERENCES "PayrollXenditPayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "destinationId" TEXT NOT NULL REFERENCES "PayrollEmployeeDestination"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
  "currency" TEXT NOT NULL DEFAULT 'PHP' CHECK ("currency" = 'PHP'),
  "requestedBy" TEXT NOT NULL,
  "providerId" TEXT UNIQUE,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTING',
  "requestHash" TEXT NOT NULL,
  "failureCode" TEXT,
  "providerUpdatedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PayrollXenditAttempt_payoutId_createdAt_id_idx" ON "PayrollXenditAttempt"("payoutId", "createdAt", "id");
CREATE TABLE "PayrollXenditWebhookEvent" (
  "id" TEXT PRIMARY KEY,
  "attemptId" UUID NOT NULL REFERENCES "PayrollXenditAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "event" TEXT NOT NULL,
  "providerUpdatedAt" TIMESTAMPTZ(3) NOT NULL,
  "observedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PayrollXenditWebhookEvent_attemptId_observedAt_idx" ON "PayrollXenditWebhookEvent"("attemptId", "observedAt");
CREATE FUNCTION payroll_xendit_webhook_event_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Payroll Xendit webhook history is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER payroll_xendit_webhook_event_immutable
BEFORE UPDATE OR DELETE ON "PayrollXenditWebhookEvent"
FOR EACH ROW EXECUTE FUNCTION payroll_xendit_webhook_event_immutable();
