BEGIN;

CREATE TYPE "InternalConversationKind" AS ENUM ('DIRECT', 'DEPARTMENT_TEAM', 'PROJECT_STAFF');

ALTER TABLE "InternalConversation"
  ALTER COLUMN "participantKey" DROP NOT NULL,
  ALTER COLUMN "participantOneId" DROP NOT NULL,
  ALTER COLUMN "participantTwoId" DROP NOT NULL,
  ADD COLUMN "kind" "InternalConversationKind" NOT NULL DEFAULT 'DIRECT',
  ADD COLUMN "teamId" TEXT,
  ADD COLUMN "projectId" TEXT,
  ADD COLUMN "archivedName" TEXT;

CREATE UNIQUE INDEX "InternalConversation_teamId_key" ON "InternalConversation"("teamId");
CREATE UNIQUE INDEX "InternalConversation_projectId_key" ON "InternalConversation"("projectId");

ALTER TABLE "InternalConversation"
  ADD CONSTRAINT "InternalConversation_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "InternalConversation_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "InternalConversation_kind_check" CHECK (
    ("kind" = 'DIRECT' AND "participantKey" IS NOT NULL
      AND "participantOneId" IS NOT NULL AND "participantTwoId" IS NOT NULL
      AND "teamId" IS NULL AND "projectId" IS NULL AND "archivedName" IS NULL)
    OR ("kind" <> 'DIRECT' AND "participantKey" IS NULL
      AND "participantOneId" IS NULL AND "participantTwoId" IS NULL
      AND (
        ("kind" = 'DEPARTMENT_TEAM' AND "projectId" IS NULL
          AND (("teamId" IS NOT NULL) <> ("archivedName" IS NOT NULL)))
        OR ("kind" = 'PROJECT_STAFF' AND "projectId" IS NOT NULL
          AND "teamId" IS NULL AND "archivedName" IS NULL)
      ))
  );

CREATE FUNCTION provision_department_team_chat() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public."InternalConversation" ("id", "kind", "teamId", "createdAt", "updatedAt")
  VALUES ('team-chat-' || gen_random_uuid()::text, 'DEPARTMENT_TEAM', NEW.id, NEW."createdAt", NEW."updatedAt")
  ON CONFLICT ("teamId") DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER internal_team_chat_team_inserted
AFTER INSERT ON "Team"
FOR EACH ROW EXECUTE FUNCTION provision_department_team_chat();

CREATE FUNCTION eligible_missing_booking_project_chats(target_project_id text)
RETURNS TABLE (project_id text, started_at timestamp, updated_at timestamp)
LANGUAGE sql STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT project.id, project."startDate", project."updatedAt"
  FROM public."Project" AS project
  JOIN public."ServiceRequest" AS booking ON booking.id = project."requestId"
  WHERE (target_project_id IS NULL OR project.id = target_project_id)
    AND project."startDate" IS NOT NULL
    AND project."status" IN ('IN_PROGRESS', 'ON_HOLD')
    AND NOT EXISTS (
      SELECT 1 FROM public."InternalConversation" AS chat WHERE chat."projectId" = project.id
    )
    AND (
      SELECT COUNT(*) FROM public."ProjectStaff" AS staff
      JOIN public."Employee" AS employee ON employee.id = staff."employeeId"
      JOIN public."User" AS account ON account.id = employee."userId"
      WHERE staff."projectId" = project.id AND account.id <> project."clientId"
        AND employee."departmentId" = booking."acceptedDepartmentId"
        AND employee."status" = 'ACTIVE' AND account."role" = 'STAFF'
        AND account."isActive" AND account."accountDeletedAt" IS NULL
    ) >= 2;
$$;

CREATE FUNCTION provision_booking_project_chats(target_project_id text) RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF target_project_id IS NOT NULL THEN
    -- Take the foreign-key lock before the advisory lock so the eventual
    -- insert cannot wait on a project writer that is waiting to provision.
    PERFORM project.id
    FROM public."Project" AS project
    WHERE project.id = target_project_id
      AND project."startDate" IS NOT NULL
      AND project."status" IN ('IN_PROGRESS', 'ON_HOLD')
      AND project."requestId" IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public."InternalConversation" AS chat WHERE chat."projectId" = project.id
      )
    FOR KEY SHARE;
    IF NOT FOUND THEN
      RETURN;
    END IF;
    -- Concurrent staffing writes must recheck the roster after the first
    -- transaction commits, even when neither saw two staff on its own.
    PERFORM pg_advisory_xact_lock(hashtextextended('nexus:project-staff-chat:' || target_project_id, 0));
  END IF;

  INSERT INTO public."InternalConversation" ("id", "kind", "projectId", "createdAt", "updatedAt")
  SELECT 'project-chat-' || md5(candidate.project_id), 'PROJECT_STAFF', candidate.project_id,
         CASE WHEN target_project_id IS NULL THEN candidate.started_at ELSE NOW() END,
         CASE WHEN target_project_id IS NULL THEN candidate.updated_at ELSE NOW() END
  FROM public.eligible_missing_booking_project_chats(target_project_id) AS candidate
  ON CONFLICT ("projectId") DO NOTHING;
END;
$$;

CREATE FUNCTION reconcile_booking_project_chats() RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  target_project_id text;
BEGIN
  -- Account and employee changes leave the project row untouched. Recheck
  -- those bookings outside the account transaction and retry busy rows later.
  FOR target_project_id IN
    SELECT project.id
    FROM public.eligible_missing_booking_project_chats(NULL) AS candidate
    JOIN public."Project" AS project ON project.id = candidate.project_id
    ORDER BY project.id
    LIMIT 50
    FOR UPDATE OF project SKIP LOCKED
  LOOP
    PERFORM public.provision_booking_project_chats(target_project_id);
  END LOOP;
END;
$$;

CREATE FUNCTION provision_staff_chat_after_activation() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.provision_booking_project_chats(NEW.id);
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER internal_project_chat_project_started
AFTER UPDATE ON "Project"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (
  NEW."startDate" IS NOT NULL
  AND NEW."status" IN ('IN_PROGRESS', 'ON_HOLD')
  AND (
    OLD."startDate" IS DISTINCT FROM NEW."startDate"
    OR OLD."status" IS DISTINCT FROM NEW."status"
    OR OLD."requestId" IS DISTINCT FROM NEW."requestId"
  )
)
EXECUTE FUNCTION provision_staff_chat_after_activation();

CREATE FUNCTION provision_staff_chat_after_assignment() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.provision_booking_project_chats(NEW."projectId");
  RETURN NEW;
END;
$$;

-- Reassignment can insert the replacement before removing the old member.
-- The threshold must use the final roster in that transaction.
CREATE CONSTRAINT TRIGGER internal_project_chat_staff_added
AFTER INSERT ON "ProjectStaff"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION provision_staff_chat_after_assignment();

CREATE CONSTRAINT TRIGGER internal_project_chat_staff_changed
AFTER UPDATE ON "ProjectStaff"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (
  OLD."projectId" IS DISTINCT FROM NEW."projectId"
  OR OLD."employeeId" IS DISTINCT FROM NEW."employeeId"
)
EXECUTE FUNCTION provision_staff_chat_after_assignment();

-- Existing team and department deletion code detaches employees before
-- deleting their teams. Keep that roster only for the deleting transaction.
CREATE FUNCTION remember_internal_team_chat_membership() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  detached jsonb;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public."Team" AS team
    JOIN public."InternalConversation" AS chat ON chat."teamId" = team.id
    JOIN public."User" AS account ON account.id = OLD."userId"
    WHERE team.id = OLD."teamId"
      AND team."departmentId" = OLD."departmentId"
      AND OLD."status" <> 'INACTIVE'
      AND account."role" = 'STAFF' AND account."isActive"
      AND account."accountDeletedAt" IS NULL
  ) THEN
    detached := COALESCE(
      NULLIF(current_setting('app.internal_team_chat_detachments', true), '')::jsonb,
      '{}'::jsonb
    );
    PERFORM set_config(
      'app.internal_team_chat_detachments',
      jsonb_set(
        detached,
        ARRAY[OLD."teamId"],
        COALESCE(detached -> OLD."teamId", '[]'::jsonb) || jsonb_build_array(OLD."userId")
      )::text,
      true
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER internal_team_chat_member_detached
BEFORE UPDATE OF "teamId" ON "Employee"
FOR EACH ROW WHEN (OLD."teamId" IS NOT NULL AND NEW."teamId" IS NULL)
EXECUTE FUNCTION remember_internal_team_chat_membership();

-- Handle both direct deletes and deletes that detached the roster first.
CREATE FUNCTION archive_deleted_team_chat() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  chat_id text;
  final_members text[];
BEGIN
  UPDATE public."InternalConversation"
  SET "teamId" = NULL, "archivedName" = OLD.name, "updatedAt" = NOW()
  WHERE "teamId" = OLD.id
  RETURNING id INTO chat_id;

  IF chat_id IS NULL THEN
    RETURN OLD;
  END IF;

  SELECT COALESCE(array_agg(account.id), ARRAY[]::text[])
  INTO final_members
  FROM public."User" AS account
  WHERE account."role" = 'STAFF' AND account."isActive"
    AND account."accountDeletedAt" IS NULL
    AND account.id IN (
      SELECT employee."userId"
      FROM public."Employee" AS employee
      WHERE employee."teamId" = OLD.id
        AND employee."departmentId" = OLD."departmentId"
        AND employee."status" <> 'INACTIVE'
      UNION
      SELECT jsonb_array_elements_text(
        NULLIF(current_setting('app.internal_team_chat_detachments', true), '')::jsonb -> OLD.id
      )
    );

  DELETE FROM public."InternalConversationParticipant"
  WHERE "conversationId" = chat_id AND NOT ("userId" = ANY(final_members));

  INSERT INTO public."InternalConversationParticipant" ("conversationId", "userId")
  SELECT chat_id, member_id FROM unnest(final_members) AS member_id
  ON CONFLICT ("conversationId", "userId") DO NOTHING;

  RETURN OLD;
END;
$$;

CREATE TRIGGER internal_team_chat_team_deleted
BEFORE DELETE ON "Team"
FOR EACH ROW EXECUTE FUNCTION archive_deleted_team_chat();

CREATE TRIGGER conversation_access_employee_team_changed
AFTER UPDATE OF "teamId", "departmentId" ON "Employee"
FOR EACH ROW WHEN (
  OLD."teamId" IS DISTINCT FROM NEW."teamId"
  OR OLD."departmentId" IS DISTINCT FROM NEW."departmentId"
) EXECUTE FUNCTION notify_conversation_access_change();

-- Backfill after installing the write triggers. Their DDL locks keep writes
-- from slipping between the backfill and trigger installation.
INSERT INTO "InternalConversation" ("id", "kind", "teamId", "createdAt", "updatedAt")
SELECT 'team-chat-' || md5(id), 'DEPARTMENT_TEAM', id, "createdAt", "updatedAt"
FROM "Team"
ON CONFLICT ("teamId") DO NOTHING;

SELECT provision_booking_project_chats(NULL);

COMMIT;
