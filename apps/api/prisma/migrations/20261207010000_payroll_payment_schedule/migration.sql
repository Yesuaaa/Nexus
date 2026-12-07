ALTER TYPE "WorkforceManagementAction" ADD VALUE 'PAYROLL_PAYMENT_SCHEDULE_CHANGED';

CREATE TABLE "PayrollPaymentSchedule" (
  "calculationId" TEXT PRIMARY KEY REFERENCES "PayrollRunCalculation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "expectedPaymentDate" DATE,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "updatedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
