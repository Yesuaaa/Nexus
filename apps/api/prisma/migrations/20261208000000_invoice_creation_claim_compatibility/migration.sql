-- Converge both billing lineages on the existing actor/key claim contract.
DO $migration$
DECLARE
    claims regclass := 'public."ExpenseCreationReceipt"'::regclass;
    previous_lock_timeout text := current_setting('lock_timeout');
BEGIN
    PERFORM set_config('lock_timeout', '5s', true);
    LOCK TABLE public."ExpenseCreationReceipt" IN ACCESS EXCLUSIVE MODE;

    IF NOT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = claims AND NOT attisdropped
          AND attname IN ('operation', 'invoiceId')
    ) THEN
        ALTER TABLE public."ExpenseCreationReceipt"
            ADD COLUMN "operation" TEXT NOT NULL DEFAULT 'EXPENSE',
            ADD COLUMN "invoiceId" TEXT,
            ADD CONSTRAINT "ExpenseCreationReceipt_operation_check" CHECK (
                ("operation" = 'EXPENSE' AND "invoiceId" IS NULL)
                OR ("operation" = 'INVOICE' AND "expenseId" IS NULL)
            ),
            ADD CONSTRAINT "ExpenseCreationReceipt_invoiceId_fkey"
                FOREIGN KEY ("invoiceId") REFERENCES public."Invoice"("id")
                ON DELETE RESTRICT ON UPDATE CASCADE;
        CREATE UNIQUE INDEX "ExpenseCreationReceipt_invoiceId_key"
            ON public."ExpenseCreationReceipt" ("invoiceId");
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_attribute a JOIN pg_attrdef d
          ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = claims AND a.attname = 'operation' AND NOT a.attisdropped
          AND a.atttypid = 'text'::regtype AND a.attnotnull
          AND pg_get_expr(d.adbin, d.adrelid) = '''EXPENSE''::text'
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = claims AND a.attname = 'invoiceId' AND NOT a.attisdropped
          AND a.atttypid = 'text'::regtype AND NOT a.attnotnull AND NOT a.atthasdef
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = claims AND conname = 'ExpenseCreationReceipt_operation_check'
          AND contype = 'c' AND convalidated
          AND pg_get_expr(conbin, conrelid) =
            '(((operation = ''EXPENSE''::text) AND ("invoiceId" IS NULL)) OR ((operation = ''INVOICE''::text) AND ("expenseId" IS NULL)))'
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = claims AND conname = 'ExpenseCreationReceipt_invoiceId_fkey'
          AND contype = 'f' AND convalidated AND NOT condeferrable
          AND confrelid = 'public."Invoice"'::regclass
          AND confupdtype = 'c' AND confdeltype = 'r'
          AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = claims AND attname = 'invoiceId')]
          AND confkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = confrelid AND attname = 'id')]
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_index
        WHERE indrelid = claims AND indexrelid = to_regclass('public."ExpenseCreationReceipt_invoiceId_key"')
          AND indisunique AND indisvalid AND indisready AND indislive AND indimmediate AND NOT indnullsnotdistinct
          AND indpred IS NULL AND indexprs IS NULL AND indnatts = 1
          AND pg_get_indexdef(indexrelid, 1, false) = '"invoiceId"'
    ) THEN
        RAISE EXCEPTION 'Existing invoice creation claim schema is incompatible';
    END IF;
    PERFORM set_config('lock_timeout', previous_lock_timeout, true);
END;
$migration$;
