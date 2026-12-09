ALTER TABLE "PayrollPeriod" ADD COLUMN "isBenefitRelease" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "PayrollPeriod" ADD CONSTRAINT payroll_benefit_release_period_check CHECK (
  NOT "isBenefitRelease" OR (
    NOT "isTransitionAdjustment"
    AND EXTRACT(MONTH FROM "startDate") = 12
    AND EXTRACT(DAY FROM "startDate") = 1
    AND "endDate" BETWEEN "startDate" AND "startDate" + 23
  )
);

CREATE UNIQUE INDEX payroll_benefit_release_year_once
  ON "PayrollPeriod" ("startDate") WHERE "isBenefitRelease";
