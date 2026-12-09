BEGIN;

ALTER TABLE "PayrollRun" ADD COLUMN "reference" TEXT NOT NULL DEFAULT '';

CREATE TABLE "PayrollRunReferenceCounter" (
  "year" INTEGER PRIMARY KEY,
  "value" BIGINT NOT NULL
);

-- The ADD COLUMN lock is held through COMMIT, so concurrent writes cannot enter during backfill.
ALTER TABLE "PayrollRun" DISABLE TRIGGER payroll_approved_run_guard;

WITH numbered AS (
  SELECT r."id",
    EXTRACT(YEAR FROM p."endDate")::integer AS year,
    row_number() OVER (
      PARTITION BY EXTRACT(YEAR FROM p."endDate")
      ORDER BY r."createdAt", r."id"
    ) AS number
  FROM "PayrollRun" r JOIN "PayrollPeriod" p ON p."id" = r."periodId"
), backfilled AS (
  UPDATE "PayrollRun" r
  SET "reference" = 'PR-' || n.year::text || '-' ||
    lpad(n.number::text, greatest(5, length(n.number::text)), '0')
  FROM numbered n WHERE r."id" = n."id"
)
INSERT INTO "PayrollRunReferenceCounter" ("year", "value")
SELECT year, max(number) FROM numbered GROUP BY year;

ALTER TABLE "PayrollRun" ENABLE TRIGGER payroll_approved_run_guard;

CREATE UNIQUE INDEX "PayrollRun_reference_key" ON "PayrollRun" ("reference");

CREATE FUNCTION assign_payroll_run_reference() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  reference_year integer;
  reference_number bigint;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."reference" IS DISTINCT FROM OLD."reference" THEN
      RAISE EXCEPTION 'Payroll run reference is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT EXTRACT(YEAR FROM "endDate")::integer INTO STRICT reference_year
  FROM "PayrollPeriod" WHERE "id" = NEW."periodId";

  INSERT INTO "PayrollRunReferenceCounter" ("year", "value")
  VALUES (reference_year, 1)
  ON CONFLICT ("year") DO UPDATE
    SET "value" = "PayrollRunReferenceCounter"."value" + 1
  RETURNING "value" INTO reference_number;

  NEW."reference" := 'PR-' || reference_year::text || '-' ||
    lpad(reference_number::text, greatest(5, length(reference_number::text)), '0');
  RETURN NEW;
END;
$$;

CREATE TRIGGER payroll_run_reference
BEFORE INSERT OR UPDATE OF "reference" ON "PayrollRun"
FOR EACH ROW EXECUTE FUNCTION assign_payroll_run_reference();

COMMIT;
