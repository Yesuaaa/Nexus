BEGIN;

DO $$
DECLARE
  runtime_oid oid;
  runtime_role name;
  client_role name;
  client_roles text;
  payroll record;
BEGIN
  -- Reuse the dedicated runtime identity verified by the hosted release.
  SELECT p.polroles[1] INTO runtime_oid
  FROM pg_catalog.pg_policy p
  WHERE p.polrelid = 'public."RegistrationEmailChallenge"'::regclass
    AND p.polname = 'auth_email_api_runtime'
    AND cardinality(p.polroles) = 1 AND p.polroles[1] <> 0;

  IF runtime_oid IS NULL AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticator') THEN
    RAISE EXCEPTION 'The verified API runtime policy is required for payroll access';
  END IF;

  SELECT string_agg(quote_ident(rolname), ', ' ORDER BY rolname) INTO client_roles
  FROM pg_catalog.pg_roles WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role');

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

  FOR payroll IN SELECT c.oid, c.relname FROM pg_catalog.pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
      AND (c.relname LIKE 'Payroll%' OR c.relname IN ('EmployeeCompensation', 'CompensationComponent'))
    ORDER BY c.relname
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', payroll.relname);
    IF client_roles IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %s', payroll.relname, client_roles);
    END IF;
    FOR client_role IN SELECT rolname FROM pg_catalog.pg_roles
      WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
    LOOP
      IF (runtime_role IS NOT NULL AND pg_catalog.pg_has_role(client_role, runtime_role, 'MEMBER'))
        OR pg_catalog.has_table_privilege(client_role, payroll.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
        OR pg_catalog.has_any_column_privilege(client_role, payroll.oid, 'SELECT, INSERT, UPDATE, REFERENCES') THEN
        RAISE EXCEPTION 'Client role % retains access to payroll table %', client_role, payroll.relname;
      END IF;
    END LOOP;

    -- The reference counter already has narrower runtime policies. Plain local
    -- PostgreSQL can use an owner or separately granted runtime role without RLS.
    IF runtime_role IS NOT NULL AND payroll.relname <> 'PayrollRunReferenceCounter' THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', payroll.relname);
      EXECUTE format(
        'CREATE POLICY payroll_api_runtime ON public.%I TO %I USING (true) WITH CHECK (true)',
        payroll.relname, runtime_role
      );
      IF NOT pg_catalog.has_table_privilege(runtime_oid, payroll.oid, 'SELECT') THEN
        RAISE EXCEPTION 'The API runtime role lacks SELECT on payroll table %', payroll.relname;
      END IF;
    END IF;
  END LOOP;
END;
$$;

COMMIT;
