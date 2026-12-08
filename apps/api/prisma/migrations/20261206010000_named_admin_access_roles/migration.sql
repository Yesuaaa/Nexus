ALTER TYPE "AccountManagementAction" ADD VALUE 'ACCESS_ROLE_CREATED';
ALTER TYPE "AccountManagementAction" ADD VALUE 'ACCESS_ROLE_UPDATED';

ALTER TABLE "AccountManagementChange" ALTER COLUMN "subjectAccountId" DROP NOT NULL;
ALTER TABLE "AccountManagementChange" ADD COLUMN "subjectAccessRoleId" VARCHAR(80);
ALTER TABLE "AccountManagementChange" ADD CONSTRAINT "account_change_one_subject_check"
CHECK (("subjectAccountId" IS NULL) <> ("subjectAccessRoleId" IS NULL));

CREATE TABLE "AdminAccessRole" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "nameKey" VARCHAR(80) NOT NULL,
    "permissions" TEXT[] NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "AdminAccessRole_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AdminAccessRole_nameKey_key" ON "AdminAccessRole"("nameKey");

CREATE TABLE "_AdminAccessAssignments" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_AdminAccessAssignments_AB_pkey" PRIMARY KEY ("A", "B"),
    CONSTRAINT "_AdminAccessAssignments_A_fkey" FOREIGN KEY ("A") REFERENCES "AdminAccessRole"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "_AdminAccessAssignments_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "_AdminAccessAssignments_B_index" ON "_AdminAccessAssignments"("B");

INSERT INTO "AdminAccessRole" ("id", "name", "nameKey", "permissions") VALUES
    ('HR', 'HR Admin', 'hr admin', ARRAY['employees:read', 'employees:create', 'employees:manage', 'departments:details', 'departments:create', 'departments:manage', 'departments:delete']),
    ('WORKFORCE', 'Workforce Admin', 'workforce admin', ARRAY['workforce:read', 'workforce:manage']),
    ('CLIENT_SERVICES', 'Client & Services Admin', 'client & services admin', ARRAY['clients:read', 'clients:create', 'services:read', 'services:create', 'services:manage', 'service-inquiries:read', 'service-inquiries:manage']),
    ('PAYROLL', 'Payroll Admin', 'payroll admin', ARRAY['payroll:read', 'payroll:manage', 'billing:read', 'billing:manage']);

INSERT INTO "_AdminAccessAssignments" ("A", "B")
SELECT profile."id", account."id"
FROM "User" account CROSS JOIN "AdminAccessRole" profile
WHERE account."role" = 'ADMIN'
  AND (account."adminAccessProfiles" IS NULL OR account."adminAccessProfiles" @> jsonb_build_array(profile."id"));

UPDATE "User" SET "adminAccessProfiles" = '[]'::jsonb WHERE "role" = 'ADMIN';

CREATE OR REPLACE FUNCTION attendance_notify_pending_adjustments(
    request_ids text[],
    include_superadmins boolean,
    reopened_ids text[] DEFAULT '{}'::text[]
) RETURNS void LANGUAGE sql AS $$
    INSERT INTO "WorkflowNotification" AS n
        (id, "userId", "attendanceAdjustmentId", type, summary)
    SELECT gen_random_uuid()::text, u.id, a.id, 'ATTENDANCE_' || a.type || '_PENDING',
        e."fullName" || ': ' ||
        CASE WHEN a.type = 'OVERTIME' THEN a."overtimeMinutes" || ' overtime minutes'
            ELSE 'attendance correction' END ||
        CASE WHEN h.id IS NULL THEN ' awaiting HR review.' ELSE ' awaiting department verification.' END
    FROM "AttendanceAdjustment" a
    JOIN "Employee" e ON e.id = a."employeeId"
    LEFT JOIN "Department" d ON d.id = e."departmentId"
    LEFT JOIN "User" h ON h.id = d."headId" AND h.role = 'STAFF' AND h."isActive"
        AND h."accountDeletedAt" IS NULL AND h.id <> a."requestedById" AND h.id IS DISTINCT FROM e."userId"
    JOIN "User" u ON u.id = h.id OR (h.id IS NULL AND u.role = 'ADMIN'
            AND (EXISTS (SELECT 1 FROM "_AdminAccessAssignments" assignment
                JOIN "AdminAccessRole" access_role ON access_role.id = assignment."A"
                WHERE assignment."B" = u.id AND 'workforce:manage' = ANY(access_role.permissions))
            OR (NOT EXISTS (SELECT 1 FROM "_AdminAccessAssignments" assignment WHERE assignment."B" = u.id)
                AND (u."adminAccessProfiles" IS NULL OR u."adminAccessProfiles" @> '["WORKFORCE"]'::jsonb))))
        OR (include_superadmins AND u.role = 'SUPERADMIN')
    WHERE a.id = ANY(request_ids) AND a.status = 'PENDING' AND a.type IN ('CORRECTION', 'OVERTIME')
        AND u."isActive" AND u."accountDeletedAt" IS NULL
        AND u.id <> a."requestedById" AND u.id IS DISTINCT FROM e."userId"
    ON CONFLICT ("userId", "attendanceAdjustmentId", type) DO UPDATE
    SET "readAt" = NULL, "createdAt" = CURRENT_TIMESTAMP, summary = EXCLUDED.summary
    WHERE n."attendanceAdjustmentId" = ANY(reopened_ids);
$$;
