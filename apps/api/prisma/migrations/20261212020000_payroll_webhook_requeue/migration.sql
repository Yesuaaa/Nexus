CREATE OR REPLACE FUNCTION payroll_xendit_webhook_event_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Payroll webhook evidence is immutable';
  END IF;
  IF ROW(OLD.id, OLD.event, OLD."providerUpdatedAt", OLD."observedAt", OLD.evidence)
    IS DISTINCT FROM ROW(NEW.id, NEW.event, NEW."providerUpdatedAt", NEW."observedAt", NEW.evidence)
    OR (OLD."processingState" <> 'PENDING' AND NOT (
      OLD."processingState" = 'INVESTIGATE_REVERSAL_ORDER'
      AND NEW."processingState" = 'PENDING' AND OLD."attemptId" IS NOT NULL
    ))
    OR (OLD."attemptId" IS NOT NULL AND OLD."attemptId" IS DISTINCT FROM NEW."attemptId")
  THEN
    RAISE EXCEPTION 'Payroll webhook evidence is immutable';
  END IF;
  RETURN NEW;
END;
$$;
