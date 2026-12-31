ALTER TABLE "PayrollPeriod" ADD CONSTRAINT payroll_period_freeze_timestamp_check
    CHECK ("status" <> 'FROZEN' OR "freezeChangedAt" IS NOT NULL);

-- A persisted freeze is deliberately separate from the short approval barrier.
-- All guarded writes check the OLD and NEW affected dates, not just the new row.
CREATE FUNCTION payroll_assert_source_dates_open(first_day date, last_day date)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    period_row record;
BEGIN
    IF first_day IS NULL THEN RETURN; END IF;
    LOCK TABLE "AttendancePolicy" IN ROW EXCLUSIVE MODE;
    -- Lock matching OPEN rows as well: a stale transaction must not miss a freeze.
    FOR period_row IN
        SELECT "status" FROM "PayrollPeriod"
        WHERE NOT "isBenefitRelease" AND NOT "isTransitionAdjustment"
          AND "startDate" <= COALESCE(last_day, 'infinity'::date)
          AND "endDate" >= first_day
        ORDER BY id FOR SHARE
    LOOP
        IF period_row.status = 'FROZEN' THEN
            RAISE EXCEPTION 'PAYROLL_PERIOD_FROZEN: Source dates belong to a frozen payroll period'
                USING ERRCODE = '23514', CONSTRAINT = 'payroll_period_source_frozen';
        END IF;
    END LOOP;
END;
$$;

CREATE FUNCTION payroll_assert_source_interval_open(first_time timestamptz, last_time timestamptz)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM payroll_assert_source_dates_open(
        (first_time AT TIME ZONE 'Asia/Manila')::date,
        ((last_time - interval '1 microsecond') AT TIME ZONE 'Asia/Manila')::date
    );
END;
$$;

CREATE FUNCTION payroll_assert_source_session_open(session_id text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    session_row record;
BEGIN
    IF session_id IS NULL THEN RETURN; END IF;
    SELECT s."startedAt", s."endedAt", d."workDate" INTO session_row
    FROM "AttendanceWorkSession" s JOIN "AttendanceWorkday" d ON d.id = s."workdayId"
    WHERE s.id = session_id;
    IF FOUND THEN
        PERFORM payroll_assert_source_interval_open(session_row."startedAt", session_row."endedAt");
        PERFORM payroll_assert_source_dates_open(session_row."workDate", session_row."workDate");
    END IF;
END;
$$;

CREATE FUNCTION payroll_guard_attendance_dates()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    parent_day date;
BEGIN
    IF TG_TABLE_NAME = 'AttendanceWorkday' THEN
        IF TG_OP <> 'INSERT' THEN
            PERFORM payroll_assert_source_dates_open(OLD."workDate", OLD."workDate");
        END IF;
        IF TG_OP <> 'DELETE' THEN
            PERFORM payroll_assert_source_dates_open(NEW."workDate", NEW."workDate");
        END IF;
    ELSIF TG_TABLE_NAME = 'AttendanceAdjustment' THEN
        IF TG_OP <> 'INSERT' THEN
            PERFORM payroll_assert_source_interval_open(OLD."proposedStartedAt", OLD."proposedEndedAt");
            PERFORM payroll_assert_source_session_open(OLD."sessionId");
        END IF;
        IF TG_OP <> 'DELETE' THEN
            PERFORM payroll_assert_source_interval_open(NEW."proposedStartedAt", NEW."proposedEndedAt");
            PERFORM payroll_assert_source_session_open(NEW."sessionId");
        END IF;
    ELSE
        IF TG_OP <> 'INSERT' THEN
            PERFORM payroll_assert_source_interval_open(OLD."startedAt", OLD."endedAt");
        END IF;
        IF TG_OP <> 'DELETE' THEN
            PERFORM payroll_assert_source_interval_open(NEW."startedAt", NEW."endedAt");
        END IF;
        IF TG_TABLE_NAME = 'AttendanceBreak' THEN
            IF TG_OP <> 'INSERT' THEN
                PERFORM payroll_assert_source_session_open(OLD."sessionId");
            END IF;
            IF TG_OP <> 'DELETE' THEN
                PERFORM payroll_assert_source_session_open(NEW."sessionId");
            END IF;
        END IF;
        IF TG_TABLE_NAME = 'AttendanceWorkSession' THEN
            IF TG_OP <> 'INSERT' THEN
                SELECT "workDate" INTO parent_day FROM "AttendanceWorkday" WHERE id = OLD."workdayId";
                PERFORM payroll_assert_source_dates_open(parent_day, parent_day);
            END IF;
            IF TG_OP <> 'DELETE' THEN
                SELECT "workDate" INTO parent_day FROM "AttendanceWorkday" WHERE id = NEW."workdayId";
                PERFORM payroll_assert_source_dates_open(parent_day, parent_day);
            END IF;
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER payroll_period_workday_guard
BEFORE INSERT OR UPDATE OR DELETE ON "AttendanceWorkday"
FOR EACH ROW EXECUTE FUNCTION payroll_guard_attendance_dates();
CREATE TRIGGER payroll_period_session_guard
BEFORE INSERT OR UPDATE OR DELETE ON "AttendanceWorkSession"
FOR EACH ROW EXECUTE FUNCTION payroll_guard_attendance_dates();
CREATE TRIGGER payroll_period_break_guard
BEFORE INSERT OR UPDATE OR DELETE ON "AttendanceBreak"
FOR EACH ROW EXECUTE FUNCTION payroll_guard_attendance_dates();
CREATE TRIGGER payroll_period_adjustment_guard
BEFORE INSERT OR UPDATE OR DELETE ON "AttendanceAdjustment"
FOR EACH ROW EXECUTE FUNCTION payroll_guard_attendance_dates();

CREATE FUNCTION payroll_guard_effective_source_dates()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    old_start date;
    old_end date;
    new_start date;
    new_end date;
    before_values jsonb;
    after_values jsonb;
BEGIN
    IF TG_TABLE_NAME = 'EmployeeCompensation' THEN
        IF TG_OP <> 'INSERT' THEN
            old_start := OLD."effectiveFrom"; old_end := OLD."effectiveTo";
            before_values := to_jsonb(OLD) - 'effectiveTo' - 'updatedAt';
        END IF;
        IF TG_OP <> 'DELETE' THEN
            new_start := NEW."effectiveFrom"; new_end := NEW."effectiveTo";
            after_values := to_jsonb(NEW) - 'effectiveTo' - 'updatedAt';
        END IF;
    ELSE
        IF TG_OP <> 'INSERT' THEN
            old_start := OLD."startDate"; old_end := OLD."lastEmployedDate";
            before_values := to_jsonb(OLD) - 'lastEmployedDate' - 'separationReason' - 'updatedAt';
        END IF;
        IF TG_OP <> 'DELETE' THEN
            new_start := NEW."startDate"; new_end := NEW."lastEmployedDate";
            after_values := to_jsonb(NEW) - 'lastEmployedDate' - 'separationReason' - 'updatedAt';
        END IF;
    END IF;
    IF TG_OP = 'UPDATE' AND before_values = after_values THEN
        -- Closing an existing version for a future-effective change affects only
        -- the dates removed or added, not the already-earned historical pay.
        IF old_end IS DISTINCT FROM new_end THEN
            PERFORM payroll_assert_source_dates_open(
                LEAST(COALESCE(old_end, 'infinity'::date), COALESCE(new_end, 'infinity'::date)) + 1,
                GREATEST(COALESCE(old_end, 'infinity'::date), COALESCE(new_end, 'infinity'::date))
            );
        END IF;
        IF TG_TABLE_NAME = 'PayrollEmploymentPeriod'
           AND to_jsonb(OLD)->'separationReason' IS DISTINCT FROM to_jsonb(NEW)->'separationReason' THEN
            PERFORM payroll_assert_source_dates_open(new_end, new_end);
        END IF;
    ELSE
        PERFORM payroll_assert_source_dates_open(old_start, old_end);
        PERFORM payroll_assert_source_dates_open(new_start, new_end);
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER payroll_period_compensation_guard
BEFORE INSERT OR UPDATE OR DELETE ON "EmployeeCompensation"
FOR EACH ROW EXECUTE FUNCTION payroll_guard_effective_source_dates();
CREATE TRIGGER payroll_period_employment_guard
BEFORE INSERT OR UPDATE OR DELETE ON "PayrollEmploymentPeriod"
FOR EACH ROW EXECUTE FUNCTION payroll_guard_effective_source_dates();

CREATE FUNCTION payroll_guard_compensation_component()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    parent_row record;
BEGIN
    IF TG_OP <> 'INSERT' THEN
        SELECT "effectiveFrom", "effectiveTo" INTO parent_row
        FROM "EmployeeCompensation" WHERE id = OLD."compensationId";
        PERFORM payroll_assert_source_dates_open(parent_row."effectiveFrom", parent_row."effectiveTo");
    END IF;
    IF TG_OP <> 'DELETE' THEN
        SELECT "effectiveFrom", "effectiveTo" INTO parent_row
        FROM "EmployeeCompensation" WHERE id = NEW."compensationId";
        PERFORM payroll_assert_source_dates_open(parent_row."effectiveFrom", parent_row."effectiveTo");
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER payroll_period_compensation_component_guard
BEFORE INSERT OR UPDATE OR DELETE ON "CompensationComponent"
FOR EACH ROW EXECUTE FUNCTION payroll_guard_compensation_component();
