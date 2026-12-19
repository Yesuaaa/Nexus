BEGIN;

CREATE TABLE "PayrollBankTransferBatch" (
  "id" TEXT PRIMARY KEY,
  "batchId" TEXT NOT NULL REFERENCES "PayrollDisbursementBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestId" UUID NOT NULL,
  "requestHash" TEXT NOT NULL,
  "preparedById" TEXT NOT NULL,
  "preparedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("batchId", "requestId")
);

CREATE TABLE "PayrollBankPaymentInstruction" (
  "id" TEXT PRIMARY KEY,
  "bankBatchId" TEXT NOT NULL REFERENCES "PayrollBankTransferBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "payoutItemId" TEXT NOT NULL REFERENCES "PayrollDisbursementItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "employeeId" TEXT NOT NULL,
  "destinationId" TEXT NOT NULL REFERENCES "PayrollEmployeeDestination"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "destinationSnapshot" JSONB NOT NULL,
  "approvedAmount" DECIMAL(14,2) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'PHP',
  "releasedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  UNIQUE ("bankBatchId", "payoutItemId"),
  CHECK ("currency" = 'PHP' AND "amount" > 0 AND "amount" <= "approvedAmount"),
  CHECK ("releasedAmount" >= 0 AND "releasedAmount" <= "amount")
);
CREATE INDEX "PayrollBankPaymentInstruction_payoutItemId_idx"
  ON "PayrollBankPaymentInstruction"("payoutItemId");
CREATE INDEX "PayrollBankPaymentInstruction_destinationId_idx"
  ON "PayrollBankPaymentInstruction"("destinationId");

ALTER TABLE "PayrollVerifiedSettlement" ADD COLUMN "bankInstructionId" TEXT
  REFERENCES "PayrollBankPaymentInstruction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "PayrollVerifiedSettlement_bankInstructionId_idx"
  ON "PayrollVerifiedSettlement"("bankInstructionId");

CREATE FUNCTION guard_payroll_bank_instruction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR
     (to_jsonb(NEW) - 'releasedAmount') IS DISTINCT FROM (to_jsonb(OLD) - 'releasedAmount') OR
     NEW."releasedAmount" < OLD."releasedAmount" THEN
    RAISE EXCEPTION 'Prepared bank payment instructions are immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER payroll_bank_instruction_guard BEFORE UPDATE OR DELETE ON "PayrollBankPaymentInstruction"
  FOR EACH ROW EXECUTE FUNCTION guard_payroll_bank_instruction();

CREATE FUNCTION guard_payroll_bank_batch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Prepared bank transfer batches are immutable';
END;
$$;
CREATE TRIGGER payroll_bank_batch_guard BEFORE UPDATE OR DELETE ON "PayrollBankTransferBatch"
  FOR EACH ROW EXECUTE FUNCTION guard_payroll_bank_batch();

DO $$
DECLARE
  table_name text;
  runtime_role name;
  client_role name;
BEGIN
  SELECT role.rolname INTO runtime_role
    FROM pg_policy policy JOIN pg_roles role ON role.oid = policy.polroles[1]
    WHERE policy.polrelid = 'public."PayrollVerifiedSettlement"'::regclass
      AND policy.polname = 'payroll_api_runtime'
      AND cardinality(policy.polroles) = 1;
  IF runtime_role IS NULL AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
    RAISE EXCEPTION 'The verified API runtime policy is required for payroll bank allocations';
  END IF;

  FOREACH table_name IN ARRAY ARRAY['PayrollBankTransferBatch', 'PayrollBankPaymentInstruction']
  LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', table_name);
    FOR client_role IN SELECT rolname FROM pg_roles
      WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
    LOOP
      EXECUTE format('REVOKE ALL ON public.%I FROM %I', table_name, client_role);
    END LOOP;
    IF runtime_role IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
      EXECUTE format('GRANT SELECT, INSERT ON public.%I TO %I', table_name, runtime_role);
      EXECUTE format('CREATE POLICY payroll_api_runtime ON public.%I TO %I USING (true) WITH CHECK (true)', table_name, runtime_role);
    END IF;
  END LOOP;
  IF runtime_role IS NOT NULL THEN
    EXECUTE format('GRANT UPDATE ("releasedAmount") ON public."PayrollBankPaymentInstruction" TO %I', runtime_role);
  END IF;
END;
$$;

COMMIT;
