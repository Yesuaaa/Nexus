ALTER TABLE "PayrollEmployeeDestination"
ADD COLUMN "environment" TEXT NOT NULL DEFAULT 'XENDIT_TEST'
CHECK ("environment" IN ('XENDIT_TEST', 'REAL'));

DROP INDEX "payroll_employee_destination_approved_uq";
DROP INDEX "payroll_employee_destination_open_uq";
CREATE UNIQUE INDEX "payroll_employee_destination_approved_uq"
ON "PayrollEmployeeDestination" ("employeeId", "environment") WHERE "status" = 'APPROVED';
CREATE UNIQUE INDEX "payroll_employee_destination_open_uq"
ON "PayrollEmployeeDestination" ("employeeId", "environment") WHERE "status" IN ('DRAFT', 'PENDING');

CREATE FUNCTION prevent_payroll_destination_recipient_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(OLD."employeeId", OLD."environment", OLD."channel", OLD."holderName",
         OLD."masked", OLD."ciphertext", OLD."nonce", OLD."tag", OLD."keyVersion")
     IS DISTINCT FROM
     ROW(NEW."employeeId", NEW."environment", NEW."channel", NEW."holderName",
         NEW."masked", NEW."ciphertext", NEW."nonce", NEW."tag", NEW."keyVersion")
  THEN
    RAISE EXCEPTION 'Replace the payout destination to change recipient details' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER payroll_destination_recipient_immutable
BEFORE UPDATE ON "PayrollEmployeeDestination"
FOR EACH ROW EXECUTE FUNCTION prevent_payroll_destination_recipient_change();

-- Only synthetic Xendit Test Mode request bodies are stored here.
ALTER TABLE "PayrollXenditAttempt" ADD COLUMN "requestPayload" TEXT;
CREATE FUNCTION prevent_payroll_xendit_request_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(OLD."id", OLD."payoutId", OLD."destinationId", OLD."amount", OLD."currency",
         OLD."requestHash", OLD."requestPayload")
     IS DISTINCT FROM
     ROW(NEW."id", NEW."payoutId", NEW."destinationId", NEW."amount", NEW."currency",
         NEW."requestHash", NEW."requestPayload")
  THEN
    RAISE EXCEPTION 'Payroll Xendit attempt request is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER payroll_xendit_attempt_request_immutable
BEFORE UPDATE ON "PayrollXenditAttempt"
FOR EACH ROW EXECUTE FUNCTION prevent_payroll_xendit_request_change();
