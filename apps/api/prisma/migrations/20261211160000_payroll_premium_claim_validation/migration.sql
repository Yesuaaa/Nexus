CREATE OR REPLACE FUNCTION payroll_premium_claim_validate() RETURNS trigger LANGUAGE plpgsql AS $$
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
