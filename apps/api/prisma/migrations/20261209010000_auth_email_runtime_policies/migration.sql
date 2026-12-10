BEGIN;

ALTER TABLE public."RegistrationEmailChallenge" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."PasswordResetChallenge" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public."RegistrationEmailChallenge", public."PasswordResetChallenge" FROM PUBLIC;

DO $$
DECLARE
    -- The approved release passes the OID read from its verified runtime connection.
    -- The application name is migration input. The installed policies use the role itself.
    runtime_oid oid := substring(current_setting('application_name')
        FROM '^(?:Supavisor - )?nexus-release-auth:([0-9]+)$')::oid;
    runtime_role name;
    client_role name;
BEGIN
    IF runtime_oid IS NULL AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticator') THEN
        RAISE EXCEPTION 'The database release must supply the API runtime role for the auth email policies';
    END IF;

    IF runtime_oid IS NOT NULL THEN
        SELECT rolname INTO runtime_role FROM pg_catalog.pg_roles WHERE oid = runtime_oid AND rolcanlogin;
        IF runtime_role IS NULL OR runtime_role = current_user THEN
            RAISE EXCEPTION 'Expected a dedicated API runtime role for the auth email policies';
        END IF;
    END IF;

    FOR client_role IN SELECT rolname FROM pg_catalog.pg_roles
        WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
    LOOP
        IF runtime_role IS NOT NULL AND pg_catalog.pg_has_role(client_role, runtime_role, 'MEMBER') THEN
            RAISE EXCEPTION 'The API runtime role must be isolated from Supabase client roles';
        END IF;
        EXECUTE format('REVOKE ALL ON public."RegistrationEmailChallenge", public."PasswordResetChallenge" FROM %I', client_role);
    END LOOP;

    IF runtime_role IS NOT NULL THEN
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public."RegistrationEmailChallenge", public."PasswordResetChallenge" TO %I', runtime_role);
        EXECUTE format('CREATE POLICY auth_email_api_runtime ON public."RegistrationEmailChallenge" TO %I USING (true) WITH CHECK (true)', runtime_role);
        EXECUTE format('CREATE POLICY auth_email_api_runtime ON public."PasswordResetChallenge" TO %I USING (true) WITH CHECK (true)', runtime_role);
    END IF;
END;
$$;

COMMIT;
