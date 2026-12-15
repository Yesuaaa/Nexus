CREATE TABLE "PayrollEmployeeLoanChange" (
  "id" TEXT PRIMARY KEY,
  "loanId" TEXT NOT NULL REFERENCES "PayrollEmployeeLoan" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "kind" VARCHAR(24) NOT NULL CHECK ("kind" IN ('AMENDMENT', 'PRINCIPAL_ADJUSTMENT', 'PAYOFF', 'RETRY')),
  "effectiveFrom" DATE NOT NULL,
  "evidenceReference" VARCHAR(250) NOT NULL,
  "authorizationReference" VARCHAR(250) NOT NULL,
  "authorizedThrough" DATE NOT NULL CHECK ("authorizedThrough" >= "effectiveFrom"),
  "reason" VARCHAR(500) NOT NULL,
  "balanceAdjustment" DECIMAL(14,2) NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("id", "loanId"),
  UNIQUE ("loanId", "evidenceReference"),
  CHECK ("kind" NOT IN ('AMENDMENT', 'RETRY') OR "balanceAdjustment" = 0)
);
ALTER TABLE "PayrollLoanInstallment"
  DROP CONSTRAINT "PayrollLoanInstallment_loanId_dueDate_key",
  ADD COLUMN "changeId" TEXT,
  ADD UNIQUE ("changeId", "dueDate"),
  ADD UNIQUE ("id", "loanId"),
  ADD FOREIGN KEY ("changeId", "loanId") REFERENCES "PayrollEmployeeLoanChange" ("id", "loanId") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "payroll_loan_initial_due_date" ON "PayrollLoanInstallment" ("loanId", "dueDate") WHERE "changeId" IS NULL;
CREATE TABLE "PayrollLoanInstallmentReplacement" (
  "installmentId" TEXT PRIMARY KEY,
  "loanId" TEXT NOT NULL,
  "changeId" TEXT NOT NULL,
  "retainedAmount" DECIMAL(14,2) NOT NULL CHECK ("retainedAmount" >= 0),
  UNIQUE ("installmentId", "loanId"),
  FOREIGN KEY ("installmentId", "loanId") REFERENCES "PayrollLoanInstallment" ("id", "loanId") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("changeId", "loanId") REFERENCES "PayrollEmployeeLoanChange" ("id", "loanId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TRIGGER payroll_employee_loan_change_immutable BEFORE UPDATE OR DELETE ON "PayrollEmployeeLoanChange"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_loan_agreement();
CREATE TRIGGER payroll_loan_installment_replacement_immutable BEFORE UPDATE OR DELETE ON "PayrollLoanInstallmentReplacement"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_loan_agreement();
