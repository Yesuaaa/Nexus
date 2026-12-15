BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE public."ProjectConsultation" (
  "id" TEXT PRIMARY KEY,
  "projectMessageId" TEXT NOT NULL UNIQUE
    REFERENCES public."ProjectMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "invitationHash" VARCHAR(64) NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "location" VARCHAR(1000) NOT NULL,
  "notes" VARCHAR(2000) NOT NULL,
  "status" public."WorkflowConsultationStatus" NOT NULL DEFAULT 'SCHEDULED',
  "version" INTEGER NOT NULL DEFAULT 0,
  "proposedStartsAt" TIMESTAMP(3),
  "rescheduleNote" VARCHAR(2000),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE INDEX "ProjectConsultation_status_startsAt_endsAt_idx"
  ON public."ProjectConsultation" ("status", "startsAt", "endsAt");
ALTER TABLE public."ProjectConsultation" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."ProjectConsultation" FROM PUBLIC;

-- Inserts invalidate the conversation through the existing message trigger.
CREATE FUNCTION public.notify_project_consultation_update() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE project_id TEXT;
BEGIN
  IF TG_RELID <> 'public."ProjectConsultation"'::regclass THEN
    RETURN NULL;
  END IF;
  SELECT "projectId" INTO project_id FROM public."ProjectMessage"
  WHERE id = NEW."projectMessageId" AND "clientVisible";
  IF project_id IS NOT NULL
     AND to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL THEN
    EXECUTE 'SELECT realtime.send($1, $2, $3, $4)'
      USING '{}'::jsonb, 'messages-changed', 'project-conversation:' || project_id, true;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Project consultation notification failed (%): %', SQLSTATE, TG_NAME;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.close_project_consultations() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE affected_projects TEXT[];
BEGIN
  IF TG_RELID = 'public."Project"'::regclass THEN
    affected_projects := ARRAY[NEW.id];
  ELSIF TG_RELID = 'public."Department"'::regclass THEN
    SELECT array_agg(project.id) INTO affected_projects
    FROM public."ServiceRequest" AS booking
    JOIN public."Project" AS project ON project."requestId" = booking.id
    WHERE booking."acceptedDepartmentId" = NEW.id
      AND project."status" NOT IN ('COMPLETED', 'CANCELLED');
  ELSE
    RETURN NULL;
  END IF;

  UPDATE public."ProjectConsultation" AS consultation
  SET "status" = CASE
        WHEN consultation."endsAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
          THEN 'COMPLETED'::public."WorkflowConsultationStatus"
        ELSE 'CANCELLED'::public."WorkflowConsultationStatus"
      END,
      "proposedStartsAt" = NULL,
      "rescheduleNote" = NULL,
      "version" = consultation."version" + 1,
      "updatedAt" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
  FROM public."ProjectMessage" AS message
  WHERE message."projectId" = ANY(affected_projects)
    AND consultation."projectMessageId" = message.id
    AND consultation."status" = 'SCHEDULED';
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_project_consultation_update(),
  public.close_project_consultations() FROM PUBLIC;

DO $$
DECLARE
  runtime_oid oid;
  runtime_role name;
  client_role name;
BEGIN
  SELECT p.polroles[1] INTO runtime_oid
  FROM pg_catalog.pg_policy p
  WHERE p.polrelid = 'public."RegistrationEmailChallenge"'::regclass
    AND p.polname = 'auth_email_api_runtime'
    AND cardinality(p.polroles) = 1 AND p.polroles[1] <> 0;

  IF runtime_oid IS NULL AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticator') THEN
    RAISE EXCEPTION 'The verified API runtime policy is required for project consultations';
  END IF;

  IF runtime_oid IS NOT NULL THEN
    SELECT rolname INTO runtime_role FROM pg_catalog.pg_roles WHERE oid = runtime_oid AND rolcanlogin;
    IF runtime_role IS NULL OR runtime_role = current_user OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policy p
      WHERE p.polrelid = 'public."PasswordResetChallenge"'::regclass
        AND p.polname = 'auth_email_api_runtime' AND p.polroles = ARRAY[runtime_oid]
    ) THEN
      RAISE EXCEPTION 'Expected the verified dedicated API runtime role';
    END IF;
  END IF;

  FOR client_role IN SELECT rolname FROM pg_catalog.pg_roles
    WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
  LOOP
    IF runtime_role IS NOT NULL AND pg_catalog.pg_has_role(client_role, runtime_role, 'MEMBER') THEN
      RAISE EXCEPTION 'The API runtime role must be isolated from Supabase client roles';
    END IF;
    EXECUTE format('REVOKE ALL ON public."ProjectConsultation" FROM %I', client_role);
    EXECUTE format('REVOKE ALL ON FUNCTION public.notify_project_consultation_update(), public.close_project_consultations() FROM %I', client_role);
  END LOOP;

  IF runtime_role IS NOT NULL THEN
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public."ProjectConsultation" TO %I', runtime_role);
    EXECUTE format('CREATE POLICY project_consultation_runtime ON public."ProjectConsultation" FOR ALL TO %I USING (true) WITH CHECK (true)', runtime_role);
  END IF;
END;
$$;

CREATE TRIGGER project_consultation_update
AFTER UPDATE ON public."ProjectConsultation"
FOR EACH ROW EXECUTE FUNCTION public.notify_project_consultation_update();

CREATE TRIGGER project_consultation_archive
AFTER UPDATE OF "status" ON public."Project"
FOR EACH ROW WHEN (
  OLD."status" IS DISTINCT FROM NEW."status"
  AND NEW."status" IN ('COMPLETED', 'CANCELLED')
)
EXECUTE FUNCTION public.close_project_consultations();

CREATE TRIGGER project_consultation_head_handoff
AFTER UPDATE OF "headId" ON public."Department"
FOR EACH ROW WHEN (OLD."headId" IS DISTINCT FROM NEW."headId")
EXECUTE FUNCTION public.close_project_consultations();

COMMIT;
