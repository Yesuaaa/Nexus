# Payroll disbursement foundation

A batch references the approved, complete calculation revision and its immutable employee snapshots. It never calculates compensation again. Preparation uses a database transaction, an advisory lock, and a unique calculation reference. Repeating preparation returns the original batch, including after cancellation. The workforce audit records preparation, validation, and cancellation in the same transaction as the batch change. Payslip publication is independent of batch preparation and settlement.

Admin can prepare, validate, and cancel. Superadmin can inspect. Positive net amounts remain blocked for live payroll. Zero net amounts require no payout. Malformed and non-PHP snapshots are rejected. The local simulator generates synthetic bank or e-wallet fixtures and stores four generated display digits.

## Xendit sandbox

In development or test, set `PAYROLL_XENDIT_TEST_ENABLED=true`, `PAYROLL_XENDIT_TEST_WALLET` to a synthetic GCash number, and configure `XENDIT_TEST_SECRET_KEY` with a test key that has Money Out permission. Set `XENDIT_TEST_WEBHOOK_TOKEN` and point the Xendit test payout webhook at `/api/webhooks/xendit/payroll-test` on the public API origin. The browser sends the payroll item ID, and the API uses the approved net amount and the configured test wallet. [Xendit Create Payout](https://docs.xendit.co/apidocs/create-payout-v3) · [Xendit Payout Webhook](https://docs.xendit.co/apidocs/payout-v3-webhook)

Validate the batch, then use **Send Xendit sandbox payout** on a positive item. A retry reuses the stored idempotency key. **Check Xendit sandbox payout** and authenticated callbacks retrieve the payout from Xendit. Results appear on the payout row. They leave payroll totals, the batch's production status, and payslips unchanged.

## Local setup and migration

- In the ignored `apps/api/.env` file, set `PAYROLL_LOCAL_SIMULATOR=true` and run the API in development mode against a disposable database. Production mode rejects simulator writes even if the flag is set. Each item accepts one immutable test destination and one attempt. Replay the same UUID and outcome to read the original result. A different UUID or outcome cannot replace an attempt, including pending or failed attempts.
- Apply `20261118100000_payroll_disbursement_foundation` before `20261118110000_payroll_disbursement_sandbox`. The latter backfills existing batches from approved payroll item amounts and adds unique constraints on original payroll item, sandbox destination, simulated attempt, and idempotency key.
- The `20261206050000_xendit_sandbox_payroll_payout` migration stores the Xendit sandbox attempts separately from the local simulator.
