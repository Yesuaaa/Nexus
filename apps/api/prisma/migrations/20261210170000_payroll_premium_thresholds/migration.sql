ALTER TABLE "PayrollPremiumPolicy"
  ADD COLUMN "monthlyOvertimeThresholdMinutes" INTEGER,
  ADD COLUMN "dailyOvertimeThresholdMinutes" INTEGER,
  ADD COLUMN "hourlyOvertimeThresholdMinutes" INTEGER,
  ADD CONSTRAINT "premium_monthly_overtime_threshold_check" CHECK ("monthlyOvertimeThresholdMinutes" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "premium_daily_overtime_threshold_check" CHECK ("dailyOvertimeThresholdMinutes" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "premium_hourly_overtime_threshold_check" CHECK ("hourlyOvertimeThresholdMinutes" BETWEEN 1 AND 1440);
