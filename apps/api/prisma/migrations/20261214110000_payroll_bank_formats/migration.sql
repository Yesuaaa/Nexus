BEGIN;

-- CreateTable
CREATE TABLE "PayrollBankFormatProfile" (
    "id" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retiredAt" TIMESTAMPTZ(3),
    "retiredBy" TEXT,

    CONSTRAINT "PayrollBankFormatProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollBankFormatVersion" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "institution" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "configuration" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedAt" TIMESTAMPTZ(3),
    "activatedBy" TEXT,

    CONSTRAINT "PayrollBankFormatVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollBankFileExport" (
    "id" UUID NOT NULL,
    "bankBatchId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "requestId" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "instructionCount" INTEGER NOT NULL,
    "total" DECIMAL(16,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "artifact" JSONB NOT NULL,

    CONSTRAINT "PayrollBankFileExport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PayrollBankFormatVersion_profileId_version_key" ON "PayrollBankFormatVersion"("profileId", "version");

-- CreateIndex
CREATE INDEX "PayrollBankFileExport_bankBatchId_createdAt_idx" ON "PayrollBankFileExport"("bankBatchId", "createdAt");

-- CreateIndex
CREATE INDEX "PayrollBankFileExport_versionId_idx" ON "PayrollBankFileExport"("versionId");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollBankFileExport_bankBatchId_requestId_key" ON "PayrollBankFileExport"("bankBatchId", "requestId");

-- AddForeignKey
ALTER TABLE "PayrollBankFormatVersion" ADD CONSTRAINT "PayrollBankFormatVersion_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "PayrollBankFormatProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBankFileExport" ADD CONSTRAINT "PayrollBankFileExport_bankBatchId_fkey" FOREIGN KEY ("bankBatchId") REFERENCES "PayrollBankTransferBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBankFileExport" ADD CONSTRAINT "PayrollBankFileExport_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "PayrollBankFormatVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE UNIQUE INDEX "PayrollBankFormatVersion_one_active"
    ON "PayrollBankFormatVersion"("profileId") WHERE "active";

CREATE FUNCTION guard_payroll_bank_format_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Bank format version history is immutable';
    END IF;
    IF (to_jsonb(NEW) - 'active' - 'activatedAt' - 'activatedBy')
        IS DISTINCT FROM (to_jsonb(OLD) - 'active' - 'activatedAt' - 'activatedBy')
       OR (OLD."activatedAt" IS NOT NULL AND (
            NEW."activatedAt" IS DISTINCT FROM OLD."activatedAt"
            OR NEW."activatedBy" IS DISTINCT FROM OLD."activatedBy"
            OR (NOT OLD."active" AND NEW."active")))
       OR (NEW."active" AND (NEW."activatedAt" IS NULL OR NEW."activatedBy" IS NULL))
    THEN
        RAISE EXCEPTION 'Bank format version history is immutable';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "PayrollBankFormatVersion_guard"
    BEFORE UPDATE OR DELETE ON "PayrollBankFormatVersion"
    FOR EACH ROW EXECUTE FUNCTION guard_payroll_bank_format_version();

CREATE FUNCTION guard_payroll_bank_file_export() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Bank file export history is immutable';
END;
$$;

CREATE TRIGGER "PayrollBankFileExport_guard"
    BEFORE UPDATE OR DELETE ON "PayrollBankFileExport"
    FOR EACH ROW EXECUTE FUNCTION guard_payroll_bank_file_export();

DO $$
DECLARE
    table_name text;
    runtime_role name;
    client_role name;
BEGIN
    SELECT role.rolname INTO runtime_role
    FROM pg_policy policy JOIN pg_roles role ON role.oid = policy.polroles[1]
    WHERE policy.polrelid = 'public."PayrollBankPaymentInstruction"'::regclass
      AND policy.polname = 'payroll_api_runtime'
      AND cardinality(policy.polroles) = 1;
    IF runtime_role IS NULL AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
        RAISE EXCEPTION 'The verified API runtime policy is required for payroll bank exports';
    END IF;

    FOREACH table_name IN ARRAY ARRAY['PayrollBankFormatProfile', 'PayrollBankFormatVersion', 'PayrollBankFileExport']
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
        EXECUTE format('GRANT UPDATE ("retiredAt", "retiredBy") ON public."PayrollBankFormatProfile" TO %I', runtime_role);
        EXECUTE format('GRANT UPDATE ("active", "activatedAt", "activatedBy") ON public."PayrollBankFormatVersion" TO %I', runtime_role);
    END IF;
END;
$$;

COMMIT;
