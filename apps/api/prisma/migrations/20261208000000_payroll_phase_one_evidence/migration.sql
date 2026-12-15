ALTER TYPE "WorkforceManagementSubject" ADD VALUE 'PAYROLL_EMPLOYMENT_PERIOD';
ALTER TYPE "WorkforceManagementSubject" ADD VALUE 'PAYROLL_VERIFIED_SETTLEMENT';

CREATE TABLE "PayrollEmploymentPeriod" (
    "id" TEXT PRIMARY KEY,
    "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "startDate" DATE NOT NULL,
    "lastEmployedDate" DATE,
    "separationReason" VARCHAR(500),
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CHECK ("lastEmployedDate" IS NULL OR "lastEmployedDate" >= "startDate"),
    CHECK (("verifiedById" IS NULL) = ("verifiedAt" IS NULL))
);
CREATE UNIQUE INDEX "PayrollEmploymentPeriod_employeeId_startDate_key"
    ON "PayrollEmploymentPeriod"("employeeId", "startDate");

CREATE TABLE "PayrollVerifiedSettlement" (
    "id" TEXT PRIMARY KEY,
    "itemId" TEXT NOT NULL REFERENCES "PayrollRunItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
    "paymentDate" DATE NOT NULL,
    "method" VARCHAR(80) NOT NULL,
    "reference" VARCHAR(160) NOT NULL,
    "evidence" VARCHAR(2000) NOT NULL,
    "verifiedById" TEXT NOT NULL,
    "verifiedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversesId" TEXT REFERENCES "PayrollVerifiedSettlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PayrollVerifiedSettlement_reference_key" ON "PayrollVerifiedSettlement"("reference");
CREATE UNIQUE INDEX "PayrollVerifiedSettlement_reversesId_key" ON "PayrollVerifiedSettlement"("reversesId");
CREATE INDEX "PayrollVerifiedSettlement_itemId_paymentDate_idx" ON "PayrollVerifiedSettlement"("itemId", "paymentDate");
