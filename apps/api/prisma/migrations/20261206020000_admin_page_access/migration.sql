ALTER TABLE "User" ADD COLUMN "adminPageAccess" JSONB;
ALTER TABLE "User" ADD CONSTRAINT "User_adminPageAccess_check"
CHECK ("adminPageAccess" IS NULL OR jsonb_typeof("adminPageAccess") = 'array');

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
            AND (u."adminPageAccess" @> '["workforce-requests:edit"]'::jsonb OR (u."adminPageAccess" IS NULL AND (EXISTS (SELECT 1 FROM "_AdminAccessAssignments" assignment
                JOIN "AdminAccessRole" access_role ON access_role.id = assignment."A"
                WHERE assignment."B" = u.id AND 'workforce:manage' = ANY(access_role.permissions))
            OR (NOT EXISTS (SELECT 1 FROM "_AdminAccessAssignments" assignment WHERE assignment."B" = u.id)
                AND (u."adminAccessProfiles" IS NULL OR u."adminAccessProfiles" @> '["WORKFORCE"]'::jsonb))))))
        OR (include_superadmins AND u.role = 'SUPERADMIN')
    WHERE a.id = ANY(request_ids) AND a.status = 'PENDING' AND a.type IN ('CORRECTION', 'OVERTIME')
        AND u."isActive" AND u."accountDeletedAt" IS NULL
        AND u.id <> a."requestedById" AND u.id IS DISTINCT FROM e."userId"
    ON CONFLICT ("userId", "attendanceAdjustmentId", type) DO UPDATE
    SET "readAt" = NULL, "createdAt" = CURRENT_TIMESTAMP, summary = EXCLUDED.summary
    WHERE n."attendanceAdjustmentId" = ANY(reopened_ids);
$$;
