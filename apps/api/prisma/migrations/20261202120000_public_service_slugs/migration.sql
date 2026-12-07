BEGIN;

ALTER TABLE "Service" ADD COLUMN "slug" TEXT;
CREATE UNIQUE INDEX "Service_slug_key" ON "Service"("slug");

CREATE FUNCTION allocate_service_slug(service_name text, service_id text)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
    base text;
    candidate text;
    suffix integer := 1;
BEGIN
    base := trim(both '-' from left(regexp_replace(
        lower(regexp_replace(normalize(service_name, NFKD),
            U&'[\0300-\036F]', '', 'g') COLLATE "C"),
        '[^a-z0-9]+', '-', 'g'
    ), 65));
    base := coalesce(nullif(base, ''), 'service');
    candidate := base;
    WHILE EXISTS (
        SELECT 1 FROM "Service"
        WHERE "slug" = candidate OR ("id" = candidate AND "id" <> service_id)
    ) LOOP
        suffix := suffix + 1;
        candidate := base || '-' || suffix;
    END LOOP;
    RETURN candidate;
END;
$$;

DO $$
DECLARE
    service record;
BEGIN
    FOR service IN SELECT "id", "name" FROM "Service" ORDER BY "createdAt", "id" LOOP
        UPDATE "Service" SET "slug" = allocate_service_slug(service.name, service.id)
        WHERE "id" = service.id;
    END LOOP;
END;
$$;

ALTER TABLE "Service" ALTER COLUMN "slug" SET NOT NULL;

CREATE FUNCTION assign_service_slug()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    -- Serialize slug allocation across API instances and direct inserts.
    PERFORM pg_advisory_xact_lock(hashtextextended('nexus:service-slug', 0));
    IF EXISTS (SELECT 1 FROM "Service" WHERE "slug" = NEW."id" AND "id" <> NEW."id") THEN
        RAISE unique_violation USING MESSAGE = 'Service ID matches an existing public slug';
    END IF;
    NEW."slug" := allocate_service_slug(NEW."name", NEW."id");
    RETURN NEW;
END;
$$;

CREATE TRIGGER assign_service_slug_before_insert
BEFORE INSERT ON "Service"
FOR EACH ROW EXECUTE FUNCTION assign_service_slug();

COMMIT;
