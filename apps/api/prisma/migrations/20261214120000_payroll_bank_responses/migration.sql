BEGIN;

-- AlterTable
ALTER TABLE "PayrollVerifiedSettlement" ADD COLUMN     "bankResponseRowId" TEXT;

-- CreateTable
CREATE TABLE "PayrollBankResponseFormat" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "configuration" JSONB NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollBankResponseFormat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollBankResponseImport" (
    "id" UUID NOT NULL,
    "exportId" UUID NOT NULL,
    "formatId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "artifact" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "PayrollBankResponseImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollBankResponseRow" (
    "id" TEXT NOT NULL,
    "importId" UUID NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "bankReference" TEXT,
    "instructionReference" TEXT,
    "instructionId" TEXT,
    "amount" DECIMAL(14,2),
    "currency" CHAR(3),
    "transactionDate" DATE,
    "resultCode" TEXT,
    "classification" TEXT NOT NULL,
    "match" TEXT NOT NULL,
    "issue" TEXT,
    "priorSettlementId" TEXT,

    CONSTRAINT "PayrollBankResponseRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollBankResponseReview" (
    "id" TEXT NOT NULL,
    "rowId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollBankResponseReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PayrollBankResponseFormat_profileId_version_key" ON "PayrollBankResponseFormat"("profileId", "version");

-- CreateIndex
CREATE INDEX "PayrollBankResponseImport_formatId_idx" ON "PayrollBankResponseImport"("formatId");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollBankResponseImport_exportId_checksum_key" ON "PayrollBankResponseImport"("exportId", "checksum");

-- CreateIndex
CREATE INDEX "PayrollBankResponseRow_bankReference_idx" ON "PayrollBankResponseRow"("bankReference");

-- CreateIndex
CREATE INDEX "PayrollBankResponseRow_instructionId_idx" ON "PayrollBankResponseRow"("instructionId");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollBankResponseRow_importId_rowNumber_key" ON "PayrollBankResponseRow"("importId", "rowNumber");

-- CreateIndex
CREATE INDEX "PayrollBankResponseReview_rowId_createdAt_idx" ON "PayrollBankResponseReview"("rowId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollVerifiedSettlement_bankResponseRowId_key" ON "PayrollVerifiedSettlement"("bankResponseRowId");

-- AddForeignKey
ALTER TABLE "PayrollVerifiedSettlement" ADD CONSTRAINT "PayrollVerifiedSettlement_bankResponseRowId_fkey" FOREIGN KEY ("bankResponseRowId") REFERENCES "PayrollBankResponseRow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBankResponseFormat" ADD CONSTRAINT "PayrollBankResponseFormat_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "PayrollBankFormatProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBankResponseImport" ADD CONSTRAINT "PayrollBankResponseImport_exportId_fkey" FOREIGN KEY ("exportId") REFERENCES "PayrollBankFileExport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBankResponseImport" ADD CONSTRAINT "PayrollBankResponseImport_formatId_fkey" FOREIGN KEY ("formatId") REFERENCES "PayrollBankResponseFormat"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBankResponseRow" ADD CONSTRAINT "PayrollBankResponseRow_importId_fkey" FOREIGN KEY ("importId") REFERENCES "PayrollBankResponseImport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBankResponseRow" ADD CONSTRAINT "PayrollBankResponseRow_instructionId_fkey" FOREIGN KEY ("instructionId") REFERENCES "PayrollBankPaymentInstruction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollBankResponseReview" ADD CONSTRAINT "PayrollBankResponseReview_rowId_fkey" FOREIGN KEY ("rowId") REFERENCES "PayrollBankResponseRow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


DO $$
DECLARE
    table_name text;
    runtime_role name;
    client_role name;
BEGIN
    SELECT role.rolname INTO runtime_role
    FROM pg_policy policy JOIN pg_roles role ON role.oid = policy.polroles[1]
    WHERE policy.polrelid = 'public."PayrollBankFileExport"'::regclass
      AND policy.polname = 'payroll_api_runtime'
      AND cardinality(policy.polroles) = 1;
    IF runtime_role IS NULL AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
        RAISE EXCEPTION 'The verified API runtime policy is required for payroll bank responses';
    END IF;
    FOREACH table_name IN ARRAY ARRAY['PayrollBankResponseFormat', 'PayrollBankResponseImport', 'PayrollBankResponseRow', 'PayrollBankResponseReview']
    LOOP
        EXECUTE format('CREATE TRIGGER payroll_bank_response_immutable BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION guard_payroll_bank_file_export()', table_name);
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
END;
$$;

ALTER TABLE "PayrollBankResponseReview" ADD COLUMN "correctedInstructionId" TEXT
  REFERENCES "PayrollBankPaymentInstruction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
