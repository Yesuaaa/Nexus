BEGIN;

CREATE OR REPLACE FUNCTION public.eligible_missing_booking_project_chats(target_project_id text)
RETURNS TABLE (project_id text, started_at timestamp, updated_at timestamp)
LANGUAGE sql STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT project.id, project."startDate", project."updatedAt"
  FROM public."Project" AS project
  JOIN public."ServiceRequest" AS booking ON booking.id = project."requestId"
  WHERE (target_project_id IS NULL OR project.id = target_project_id)
    AND project."startDate" IS NOT NULL
    AND project."status" IN ('IN_PROGRESS', 'CLIENT_REVIEW', 'ON_HOLD')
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

CREATE OR REPLACE FUNCTION public.provision_booking_project_chats(target_project_id text) RETURNS void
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
      AND project."status" IN ('IN_PROGRESS', 'CLIENT_REVIEW', 'ON_HOLD')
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

CREATE OR REPLACE FUNCTION public.reconcile_booking_project_chats() RETURNS void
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

CREATE OR REPLACE FUNCTION public.provision_staff_chat_after_activation() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.provision_booking_project_chats(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS internal_project_chat_project_started ON public."Project";

CREATE CONSTRAINT TRIGGER internal_project_chat_project_started
AFTER UPDATE ON public."Project"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (
  NEW."startDate" IS NOT NULL
  AND NEW."status" IN ('IN_PROGRESS', 'CLIENT_REVIEW', 'ON_HOLD')
  AND (
    OLD."startDate" IS DISTINCT FROM NEW."startDate"
    OR OLD."status" IS DISTINCT FROM NEW."status"
    OR OLD."requestId" IS DISTINCT FROM NEW."requestId"
  )
)
EXECUTE FUNCTION public.provision_staff_chat_after_activation();

CREATE OR REPLACE FUNCTION public.provision_staff_chat_after_assignment() RETURNS trigger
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
DROP TRIGGER IF EXISTS internal_project_chat_staff_added ON public."ProjectStaff";
DROP TRIGGER IF EXISTS internal_project_chat_staff_changed ON public."ProjectStaff";

CREATE CONSTRAINT TRIGGER internal_project_chat_staff_added
AFTER INSERT ON public."ProjectStaff"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.provision_staff_chat_after_assignment();

CREATE CONSTRAINT TRIGGER internal_project_chat_staff_changed
AFTER UPDATE ON public."ProjectStaff"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (
  OLD."projectId" IS DISTINCT FROM NEW."projectId"
  OR OLD."employeeId" IS DISTINCT FROM NEW."employeeId"
)
EXECUTE FUNCTION public.provision_staff_chat_after_assignment();

COMMIT;
