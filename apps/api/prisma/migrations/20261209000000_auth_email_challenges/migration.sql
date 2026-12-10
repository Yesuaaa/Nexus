BEGIN;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);

-- A development database may already have this column from client auth work.
-- Preserve its values and reject any incompatible definition before continuing.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'User'
            AND column_name = 'emailVerifiedAt'
            AND data_type = 'timestamp without time zone' AND datetime_precision = 3
            AND is_nullable = 'YES' AND column_default IS NULL AND is_generated = 'NEVER'
            AND domain_name IS NULL
    ) THEN
        RAISE EXCEPTION 'User.emailVerifiedAt must be a nullable timestamp(3) with no default';
    END IF;
END;
$$;

ALTER TABLE "User" ADD COLUMN "emailRecoveryBlocked" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "RegistrationEmailChallenge" (
    "email" TEXT PRIMARY KEY,
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attemptsRemaining" INTEGER NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL
);

CREATE INDEX "RegistrationEmailChallenge_expiresAt_idx" ON "RegistrationEmailChallenge"("expiresAt");

CREATE TABLE "PasswordResetChallenge" (
    "userId" TEXT PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PasswordResetChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PasswordResetChallenge_tokenHash_key" ON "PasswordResetChallenge"("tokenHash");

CREATE FUNCTION invalidate_account_email_challenges() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW."email" IS DISTINCT FROM OLD."email" THEN
        NEW."emailVerifiedAt" := NULL;
        -- Editing a login address must not grant the editor password-reset access.
        NEW."emailRecoveryBlocked" := true;
    END IF;
    IF NEW."email" IS DISTINCT FROM OLD."email"
        OR NEW."passwordHash" IS DISTINCT FROM OLD."passwordHash"
        OR NEW."role" IS DISTINCT FROM OLD."role"
        OR NEW."isActive" IS DISTINCT FROM OLD."isActive"
        OR NEW."accountDeletedAt" IS DISTINCT FROM OLD."accountDeletedAt" THEN
        DELETE FROM "PasswordResetChallenge" WHERE "userId" = OLD."id";
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER invalidate_account_email_challenges
BEFORE UPDATE OF "email", "passwordHash", "role", "isActive", "accountDeletedAt" ON "User"
FOR EACH ROW EXECUTE FUNCTION invalidate_account_email_challenges();

COMMIT;
