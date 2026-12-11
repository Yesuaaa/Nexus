BEGIN;

CREATE TABLE public."WorkforceLogWindow" (
  "id" UUID PRIMARY KEY,
  "scope" TEXT NOT NULL,
  "asOf" TIMESTAMPTZ(3) NOT NULL,
  "from" TIMESTAMPTZ(3) NOT NULL,
  "to" TIMESTAMPTZ(3) NOT NULL,
  "sourceSnapshot" TEXT NOT NULL,
  "matchingIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "expiresAt" TIMESTAMPTZ(3) NOT NULL DEFAULT (clock_timestamp() + '00:10:00'::interval)
);
CREATE INDEX "WorkforceLogWindow_expiresAt_idx" ON public."WorkforceLogWindow"("expiresAt");
ALTER TABLE public."WorkforceLogWindow" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."WorkforceLogWindow" FROM PUBLIC;

DO $$
DECLARE
  runtime_oid oid;
  runtime_role name;
  client_role name;
BEGIN
  SELECT p.polroles[1] INTO runtime_oid
  FROM pg_catalog.pg_policy AS p
  WHERE p.polrelid = 'public."RegistrationEmailChallenge"'::regclass
    AND p.polname = 'auth_email_api_runtime'
    AND cardinality(p.polroles) = 1 AND p.polroles[1] <> 0;

  IF runtime_oid IS NULL AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticator') THEN
    RAISE EXCEPTION 'The verified API runtime policy is required for Workforce Logs';
  END IF;

  IF runtime_oid IS NOT NULL THEN
    SELECT rolname INTO runtime_role FROM pg_catalog.pg_roles WHERE oid = runtime_oid AND rolcanlogin;
    IF runtime_role IS NULL OR runtime_role = current_user OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policy AS p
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
    EXECUTE format('REVOKE ALL ON public."WorkforceLogWindow" FROM %I', client_role);
  END LOOP;

  IF runtime_role IS NOT NULL THEN
    EXECUTE format('GRANT SELECT, INSERT, DELETE ON public."WorkforceLogWindow" TO %I', runtime_role);
    EXECUTE format('CREATE POLICY workforce_log_window_runtime ON public."WorkforceLogWindow" FOR ALL TO %I USING (true) WITH CHECK (true)', runtime_role);
  END IF;
END;
$$;

COMMIT;
