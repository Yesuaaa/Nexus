CREATE TYPE "PayrollEmployeeLoanKind" AS ENUM ('COMPANY_ISSUED', 'GOVERNMENT_AGENCY', 'THIRD_PARTY_LENDER');

CREATE TABLE "PayrollEmployeeLoan" (
  "id" TEXT PRIMARY KEY,
  "employeeId" TEXT NOT NULL REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "kind" "PayrollEmployeeLoanKind" NOT NULL,
  "lender" VARCHAR(120) NOT NULL,
  "reference" VARCHAR(120) NOT NULL,
  "agreementReference" VARCHAR(250) NOT NULL,
  "authorizationReference" VARCHAR(250) NOT NULL,
  "authorizedFrom" DATE NOT NULL,
  "authorizedThrough" DATE NOT NULL CHECK ("authorizedThrough" >= "authorizedFrom"),
  "principal" DECIMAL(14,2) NOT NULL CHECK ("principal" > 0),
  "contractualInterest" DECIMAL(14,2) NOT NULL CHECK ("contractualInterest" >= 0),
  "allowPartial" BOOLEAN NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("employeeId", "lender", "reference")
);

CREATE TABLE "PayrollLoanInstallment" (
  "id" TEXT PRIMARY KEY,
  "loanId" TEXT NOT NULL REFERENCES "PayrollEmployeeLoan" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "dueDate" DATE NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
  UNIQUE ("loanId", "dueDate")
);
CREATE INDEX "PayrollLoanInstallment_dueDate_idx" ON "PayrollLoanInstallment" ("dueDate");

CREATE TABLE "PayrollEmployeeLoanStop" (
  "loanId" TEXT PRIMARY KEY REFERENCES "PayrollEmployeeLoan" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "effectiveFrom" DATE NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "PayrollDeductionInstallment"
  ADD COLUMN "loanInstallmentId" TEXT UNIQUE REFERENCES "PayrollLoanInstallment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "payroll_deduction_source_exclusive" CHECK ("loanInstallmentId" IS NULL OR "carryForwardId" IS NULL);

CREATE FUNCTION protect_payroll_loan_agreement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payroll loan agreements and installments are immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER payroll_employee_loan_immutable BEFORE UPDATE OR DELETE ON "PayrollEmployeeLoan"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_loan_agreement();
CREATE TRIGGER payroll_loan_installment_immutable BEFORE UPDATE OR DELETE ON "PayrollLoanInstallment"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_loan_agreement();
CREATE TRIGGER payroll_employee_loan_stop_immutable BEFORE UPDATE OR DELETE ON "PayrollEmployeeLoanStop"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_loan_agreement();
