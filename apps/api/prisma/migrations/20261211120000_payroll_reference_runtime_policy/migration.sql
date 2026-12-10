BEGIN;

ALTER TABLE public."PayrollRunReferenceCounter" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."PayrollRunReferenceCounter" FROM PUBLIC;

DO $$
DECLARE
  runtime_oid oid;
  runtime_role name;
  client_role name;
BEGIN
  -- The earlier release migration installs this policy for the verified API role.
  SELECT p.polroles[1] INTO runtime_oid
  FROM pg_catalog.pg_policy p
  WHERE p.polrelid = 'public."RegistrationEmailChallenge"'::regclass
    AND p.polname = 'auth_email_api_runtime'
    AND cardinality(p.polroles) = 1 AND p.polroles[1] <> 0;

  IF runtime_oid IS NULL AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticator') THEN
    RAISE EXCEPTION 'The verified API runtime policy is required for payroll reference access';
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

    FOR client_role IN SELECT rolname FROM pg_catalog.pg_roles
      WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
    LOOP
      IF pg_catalog.pg_has_role(client_role, runtime_role, 'MEMBER') THEN
        RAISE EXCEPTION 'The API runtime role must be isolated from Supabase client roles';
      END IF;
      EXECUTE format('REVOKE ALL ON public."PayrollRunReferenceCounter" FROM %I', client_role);
    END LOOP;

    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public."PayrollRunReferenceCounter" TO %I', runtime_role);
    EXECUTE format('CREATE POLICY payroll_reference_runtime_select ON public."PayrollRunReferenceCounter" FOR SELECT TO %I USING (true)', runtime_role);
    EXECUTE format('CREATE POLICY payroll_reference_runtime_insert ON public."PayrollRunReferenceCounter" FOR INSERT TO %I WITH CHECK (true)', runtime_role);
    EXECUTE format('CREATE POLICY payroll_reference_runtime_update ON public."PayrollRunReferenceCounter" FOR UPDATE TO %I USING (true) WITH CHECK (true)', runtime_role);
  END IF;
END;
$$;

COMMIT;
