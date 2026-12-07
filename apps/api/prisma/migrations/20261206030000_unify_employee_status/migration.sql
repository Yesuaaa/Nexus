-- Preserve existing sign-in access when reconciling older workforce records.
UPDATE "Employee" AS employee
SET "status" = CASE
  WHEN account."isActive" AND account."accountDeletedAt" IS NULL
    THEN 'ACTIVE'::"EmployeeStatus"
  ELSE 'INACTIVE'::"EmployeeStatus"
END
FROM "User" AS account
WHERE employee."userId" = account."id"
  AND account."role" IN ('ADMIN', 'STAFF')
  AND (
    (account."isActive" AND account."accountDeletedAt" IS NULL AND employee."status" = 'INACTIVE')
    OR ((NOT account."isActive" OR account."accountDeletedAt" IS NOT NULL) AND employee."status" <> 'INACTIVE')
  );
