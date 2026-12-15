CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE "PayrollPremiumEvidence" (
  "id" TEXT PRIMARY KEY,
  "itemId" TEXT NOT NULL UNIQUE REFERENCES "PayrollRunItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "evidence" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "PayrollPremiumClaim" (
  "id" TEXT PRIMARY KEY,
  "evidenceId" TEXT NOT NULL REFERENCES "PayrollPremiumEvidence"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "sessionId" TEXT NOT NULL REFERENCES "AttendanceWorkSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "overtimeId" TEXT REFERENCES "AttendanceAdjustment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "category" VARCHAR(24) NOT NULL CHECK ("category" IN ('WORK_COMPENSATION', 'NIGHT_DIFFERENTIAL')),
  "startedAt" TIMESTAMPTZ(3) NOT NULL,
  "endedAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (isfinite("startedAt") AND isfinite("endedAt") AND "startedAt" < "endedAt"),
  CONSTRAINT payroll_premium_claim_no_overlap EXCLUDE USING gist (
    "employeeId" WITH =, "category" WITH =, tstzrange("startedAt", "endedAt", '[)') WITH &&
  )
);
CREATE INDEX "PayrollPremiumClaim_employeeId_category_startedAt_idx" ON "PayrollPremiumClaim"("employeeId", "category", "startedAt");

CREATE FUNCTION payroll_premium_evidence_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Premium evidence and claims are immutable' USING ERRCODE = '23514'; END $$;
CREATE TRIGGER payroll_premium_evidence_immutable BEFORE UPDATE OR DELETE ON "PayrollPremiumEvidence" FOR EACH ROW EXECUTE FUNCTION payroll_premium_evidence_append_only();
CREATE TRIGGER payroll_premium_claim_immutable BEFORE UPDATE OR DELETE ON "PayrollPremiumClaim" FOR EACH ROW EXECUTE FUNCTION payroll_premium_evidence_append_only();

CREATE FUNCTION payroll_premium_evidence_preapproval() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM r.id FROM "PayrollRunItem" i JOIN "PayrollRunCalculation" c ON c.id = i."calculationId" JOIN "PayrollRun" r ON r.id = c."runId" WHERE i.id = NEW."itemId" AND r.status IN ('DRAFT','CALCULATED') AND c.revision = r."calculationCount" FOR UPDATE OF r;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Premium evidence must be recorded before submission' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payroll_premium_evidence_preapproval BEFORE INSERT ON "PayrollPremiumEvidence" FOR EACH ROW EXECUTE FUNCTION payroll_premium_evidence_preapproval();

CREATE FUNCTION payroll_premium_claim_validate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "PayrollPremiumEvidence" e JOIN "PayrollRunItem" i ON i.id = e."itemId"
    JOIN "PayrollRunCalculation" c ON c.id = i."calculationId" JOIN "PayrollRun" r ON r.id = c."runId"
    JOIN "PayrollPeriod" p ON p.id = r."periodId"
    JOIN "AttendanceWorkSession" s ON s.id = NEW."sessionId" AND s."employeeId" = i."employeeId"
    JOIN "AttendanceWorkday" w ON w.id = s."workdayId" AND w."employeeId" = i."employeeId"
    WHERE e.id = NEW."evidenceId" AND i."employeeId" = NEW."employeeId" AND i.status = 'CALCULATED' AND r.status = 'APPROVED'
      AND c.status = 'COMPLETE' AND c.revision = r."calculationCount"
      AND EXISTS (SELECT 1 FROM "PayrollApprovalEvent" a WHERE a."calculationId" = c.id AND a.action = 'PAYROLL_APPROVED')
      AND jsonb_typeof(e.evidence->'segments') = 'array'
      AND e.evidence->>'status' = 'CALCULATED' AND e.evidence->>'employeeId' = NEW."employeeId"
      AND e.evidence->>'itemId' = i.id AND e.evidence->>'calculationId' = c.id AND e.evidence->>'runId' = r.id
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(e.evidence->'segments') segment
        WHERE segment->>'sessionId' = NEW."sessionId"
          AND (segment->>'overtimeId') IS NOT DISTINCT FROM NEW."overtimeId"
          AND ((segment->>'timeKind' = 'FIRST_HOURS' AND NEW."overtimeId" IS NULL) OR (segment->>'timeKind' = 'OVERTIME' AND NEW."overtimeId" IS NOT NULL))
          AND (segment->>'start')::timestamptz <= NEW."startedAt"
          AND (segment->>'end')::timestamptz >= NEW."endedAt"
          AND CASE WHEN NEW.category = 'NIGHT_DIFFERENTIAL' THEN segment->>'night' = 'true' AND COALESCE((segment->>'nightDifferential')::numeric, 0) > 0
                   WHEN segment->>'timeKind' = 'FIRST_HOURS' THEN COALESCE((segment->>'additionalPremium')::numeric, 0) > 0
                   ELSE COALESCE((segment->>'overtimeEarnings')::numeric, 0) > 0 END)
      AND NEW."startedAt" >= s."startedAt" AND s."endedAt" IS NOT NULL AND NEW."endedAt" <= s."endedAt"
      AND (NEW."startedAt" AT TIME ZONE w."timeZone")::date BETWEEN p."startDate" AND p."endDate"
      AND ((NEW."endedAt" - INTERVAL '1 millisecond') AT TIME ZONE w."timeZone")::date BETWEEN p."startDate" AND p."endDate"
      AND NOT EXISTS (SELECT 1 FROM "AttendanceBreak" b WHERE b."sessionId" = s.id AND NOT b."isPaid" AND b."startedAt" < NEW."endedAt" AND (b."endedAt" IS NULL OR b."endedAt" > NEW."startedAt"))
      AND (NEW."overtimeId" IS NULL OR EXISTS (SELECT 1 FROM "AttendanceAdjustment" a WHERE a.id = NEW."overtimeId" AND a."sessionId" = s.id AND a."employeeId" = i."employeeId" AND a.type = 'OVERTIME' AND a.status = 'APPROVED' AND NEW."startedAt" >= a."proposedStartedAt" AND NEW."endedAt" <= a."proposedEndedAt"))
  ) THEN RAISE EXCEPTION 'Premium claim requires matching approved payroll and attendance evidence' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payroll_premium_claim_validate BEFORE INSERT ON "PayrollPremiumClaim" FOR EACH ROW EXECUTE FUNCTION payroll_premium_claim_validate();
