-- Preserve the equivalent index installed by the historical billing lineage.
DO $reconcile$
DECLARE
    previous_lock_timeout text := current_setting('lock_timeout');
    previous_search_path text := current_setting('search_path');
    existing_oid oid;
    expected_definition constant text :=
        'CREATE UNIQUE INDEX "InvoicePayment_offline_receipt_key" ON public."InvoicePayment" USING btree (COALESCE("methodLabel", ''''::character varying), btrim(reference)) WHERE (NULLIF(btrim(reference), ''''::text) IS NOT NULL)';
    duplicates bigint;
BEGIN
    PERFORM set_config('lock_timeout', '5s', true);
    PERFORM set_config('search_path', 'pg_catalog', true);
    <<reconcile_index>>
    BEGIN
        LOCK TABLE public."InvoicePayment" IN SHARE ROW EXCLUSIVE MODE;
        existing_oid := to_regclass('public."InvoicePayment_offline_receipt_key"');
        IF existing_oid IS NOT NULL THEN
            IF NOT EXISTS (
                SELECT 1 FROM pg_index
                WHERE indexrelid = existing_oid
                  AND indrelid = 'public."InvoicePayment"'::regclass
                  AND indisunique AND indisvalid AND indisready AND indislive
                  AND indimmediate AND NOT indnullsnotdistinct
                  AND pg_get_indexdef(indexrelid) = expected_definition
            ) THEN
                RAISE EXCEPTION 'Offline receipt index exists but is incompatible or invalid'
                    USING HINT = 'Inspect the index definition and validity before attempting migration recovery.';
            END IF;
            EXIT reconcile_index;
        END IF;
        SELECT count(*) INTO duplicates FROM (
            SELECT 1 FROM public."InvoicePayment"
            WHERE NULLIF(btrim(reference), '') IS NOT NULL
            GROUP BY COALESCE("methodLabel", ''), btrim(reference)
            HAVING count(*) > 1
        ) AS collisions;
        IF duplicates > 0 THEN
            RAISE EXCEPTION 'Offline receipt index blocked by % duplicate identity group(s)', duplicates
                USING HINT = 'Review normalized method/reference groups under financial change control.';
        END IF;
        CREATE UNIQUE INDEX "InvoicePayment_offline_receipt_key"
            ON public."InvoicePayment" ((COALESCE("methodLabel", '')), (btrim(reference)))
            WHERE NULLIF(btrim(reference), '') IS NOT NULL;
    END reconcile_index;
    PERFORM set_config('search_path', previous_search_path, true);
    PERFORM set_config('lock_timeout', previous_lock_timeout, true);
END;
$reconcile$;
