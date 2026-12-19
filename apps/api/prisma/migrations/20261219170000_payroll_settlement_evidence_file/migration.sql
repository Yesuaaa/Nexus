BEGIN;

CREATE TABLE "PayrollSettlementEvidenceFile" (
  "settlementId" TEXT PRIMARY KEY REFERENCES "PayrollVerifiedSettlement"(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  name TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  data BYTEA NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 5242880)
);

REVOKE ALL ON "PayrollSettlementEvidenceFile" FROM PUBLIC;

DO $$
DECLARE
  runtime_role name;
  client_role name;
BEGIN
  FOR client_role IN SELECT rolname FROM pg_roles
    WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
  LOOP
    EXECUTE format('REVOKE ALL ON public."PayrollSettlementEvidenceFile" FROM %I', client_role);
  END LOOP;

  SELECT role.rolname INTO runtime_role
    FROM pg_policy policy JOIN pg_roles role ON role.oid = policy.polroles[1]
    WHERE policy.polrelid = 'public."PayrollVerifiedSettlement"'::regclass
      AND policy.polname = 'payroll_api_runtime'
      AND cardinality(policy.polroles) = 1;

  IF runtime_role IS NOT NULL THEN
    ALTER TABLE "PayrollSettlementEvidenceFile" ENABLE ROW LEVEL SECURITY;
    EXECUTE format('GRANT SELECT, INSERT ON public."PayrollSettlementEvidenceFile" TO %I', runtime_role);
    EXECUTE format('CREATE POLICY payroll_api_runtime ON public."PayrollSettlementEvidenceFile" TO %I USING (true) WITH CHECK (true)', runtime_role);
  ELSIF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
    RAISE EXCEPTION 'The verified API runtime policy is required for payroll evidence';
  END IF;
END
$$;

COMMIT;
