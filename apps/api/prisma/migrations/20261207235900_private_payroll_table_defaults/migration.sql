BEGIN;

-- Protect tables created next, including when a later migration is interrupted.
ALTER DEFAULT PRIVILEGES REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;

DO $$
DECLARE
  client_role name;
  client_roles text;
BEGIN
  SELECT string_agg(quote_ident(rolname), ', ' ORDER BY rolname) INTO client_roles
  FROM pg_catalog.pg_roles WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role');
  IF client_roles IS NOT NULL THEN
    EXECUTE format('ALTER DEFAULT PRIVILEGES REVOKE ALL ON TABLES FROM %s', client_roles);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %s', client_roles);
  END IF;

  FOR client_role IN SELECT rolname FROM pg_catalog.pg_roles
    WHERE rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
  LOOP
    IF EXISTS (
      SELECT 1 FROM pg_catalog.pg_default_acl defaults
      CROSS JOIN LATERAL pg_catalog.aclexplode(defaults.defaclacl) AS privilege
      WHERE defaults.defaclrole = current_user::regrole::oid
        AND defaults.defaclnamespace IN (0, 'public'::regnamespace::oid)
        AND defaults.defaclobjtype = 'r'
        AND CASE WHEN privilege.grantee = 0 THEN true
          ELSE pg_catalog.pg_has_role(client_role, privilege.grantee, 'MEMBER') END
    ) THEN
      RAISE EXCEPTION 'Client role % inherits default privileges on release tables', client_role;
    END IF;
  END LOOP;
END;
$$;

COMMIT;
