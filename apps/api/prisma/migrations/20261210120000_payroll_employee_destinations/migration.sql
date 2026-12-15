CREATE TABLE "PayrollEmployeeDestination" (
  "id" TEXT PRIMARY KEY,
  "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "channel" TEXT NOT NULL,
  "holderName" TEXT NOT NULL,
  "masked" TEXT NOT NULL,
  "ciphertext" TEXT NOT NULL,
  "nonce" TEXT NOT NULL,
  "tag" TEXT NOT NULL,
  "keyVersion" INTEGER NOT NULL DEFAULT 1,
  "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'INACTIVE')),
  "submittedBy" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reviewedBy" TEXT REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reviewedAt" TIMESTAMPTZ(3),
  "reason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PayrollEmployeeDestination_employeeId_createdAt_idx" ON "PayrollEmployeeDestination"("employeeId", "createdAt");
CREATE INDEX "PayrollEmployeeDestination_status_createdAt_idx" ON "PayrollEmployeeDestination"("status", "createdAt");
CREATE UNIQUE INDEX "payroll_employee_destination_approved_uq" ON "PayrollEmployeeDestination"("employeeId") WHERE "status" = 'APPROVED';
CREATE UNIQUE INDEX "payroll_employee_destination_open_uq" ON "PayrollEmployeeDestination"("employeeId") WHERE "status" IN ('DRAFT', 'PENDING');
CREATE TABLE "PayrollDestinationEvent" (
  "id" TEXT PRIMARY KEY,
  "destinationId" TEXT NOT NULL REFERENCES "PayrollEmployeeDestination"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "actorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "action" TEXT NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PayrollDestinationEvent_destinationId_createdAt_idx" ON "PayrollDestinationEvent"("destinationId", "createdAt");
CREATE FUNCTION prevent_payroll_destination_event_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payroll destination history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER payroll_destination_event_immutable
BEFORE UPDATE OR DELETE ON "PayrollDestinationEvent"
FOR EACH ROW EXECUTE FUNCTION prevent_payroll_destination_event_change();
ALTER TABLE "WorkflowNotification" ADD COLUMN "payrollDestinationId" TEXT REFERENCES "PayrollEmployeeDestination"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowNotification" DROP CONSTRAINT "notification_source";
ALTER TABLE "WorkflowNotification" ADD CONSTRAINT "notification_source" CHECK (
  ("requestId" IS NOT NULL AND "eventId" IS NOT NULL AND "attendanceAdjustmentId" IS NULL AND "leaveRequestId" IS NULL AND "payrollDestinationId" IS NULL)
  OR ("requestId" IS NULL AND "eventId" IS NULL AND "attendanceAdjustmentId" IS NOT NULL AND "leaveRequestId" IS NULL AND "payrollDestinationId" IS NULL AND "type" IS NOT NULL AND "summary" IS NOT NULL)
  OR ("requestId" IS NULL AND "eventId" IS NULL AND "attendanceAdjustmentId" IS NULL AND "leaveRequestId" IS NOT NULL AND "payrollDestinationId" IS NULL AND "type" IS NOT NULL AND "summary" IS NOT NULL)
  OR ("requestId" IS NULL AND "eventId" IS NULL AND "attendanceAdjustmentId" IS NULL AND "leaveRequestId" IS NULL AND "payrollDestinationId" IS NOT NULL AND "type" IS NOT NULL AND "type" = 'PAYROLL_DESTINATION_DECIDED' AND "summary" IS NOT NULL)
);
CREATE UNIQUE INDEX "payroll_destination_notification_uq" ON "WorkflowNotification"("userId", "payrollDestinationId", "type");
