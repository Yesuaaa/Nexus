# Payroll payout destination security design

This design describes the boundary required for employee payout destination management. It does not enable payout execution.

## Current infrastructure

`payroll-documents.controller.ts` resolves a signed-in staff member to an employee through the unique user association. Payroll management routes use authentication, page grants and payroll permissions. `workforce-management-history.ts` supplies transaction-bound management audit records. Existing `PayrollSandboxDestination` contains a generated display suffix rather than a usable employee account. `payroll-xendit-payout.ts` sends a configured synthetic GCash destination and remains independent of employee destination data. A reusable server-side encryption facility for these identifiers was not identified in the inspected source.

## Test-data boundary

Free-text financial identifiers cannot be reliably classified as fictional by format or by an employee's assertion. During this phase, destination creation should accept a server-defined synthetic scenario identifier, not an account or wallet number entered by the employee. The server maps it to a fixed synthetic value. The form must state that the destination is a test fixture. The list of supported channel and fixture combinations must be bounded on the server. Xendit's published test values and supported channels should be checked for the chosen fixtures; their existence does not prove that an arbitrary syntactically valid account number is synthetic.

## Protected storage

Use authenticated encryption with a unique random nonce for every ciphertext and an authentication tag. Keep key material in server-side secret management, supplied independently of the database and source repository. Store a key identifier and encryption version with each ciphertext. Bind the employee and destination identity as authenticated associated data to prevent ciphertext substitution. Reject writes and any privileged decrypt operation when the configured key is unavailable or invalid. Never log request bodies containing identifiers, ciphertext-derived plaintext, secret keys or decrypted values.

Only a backend operation explicitly authorized to construct a provider payout should decrypt a destination. This phase does not introduce such an operation or connect this model to the existing Xendit adapter. Ordinary employee and administrator queries should select a separately stored masked representation and never select ciphertext unless required for a narrowly scoped backend operation. Protect backups, key rotation and key access with operational controls. Encryption does not prevent a compromised application process with key access from decrypting data.

## Workflow and consistency

Store immutable destination versions associated with an employee. Represent draft, pending, approved, rejected and inactive states, with actor and timestamp attribution and a rejection reason. A replacement submission creates a new version; the existing approved version remains approved until the replacement is approved. Approval must atomically deactivate the previous approved version and approve the new one, with a database-enforced single approved destination per employee. Pending and rejected versions are ineligible for payout use. Transaction locks or conditional updates must serialize competing submissions and decisions. Enforce ownership and independent administrator review on the server, including direct API calls. Superadmin retains payroll read-only access.

Record metadata-only audit events in the same transaction as changes. Persist the employee notification in the decision transaction or an outbox so retries cannot lose or duplicate it. The existing workflow notification visibility predicates and schema must be extended carefully to authorize the intended employee without exposing destination information to other recipients.

## Required verification

Use synthetic values only. Verify encryption authentication and wrong-key failure, ciphertext uniqueness, owner isolation, masked responses, administrator authorization, self-approval denial, concurrent approval and replacement, decision idempotency, rollback of audit and notification writes, redaction, and both light and dark interfaces. Do not apply migrations to a hosted database or trigger a provider payout as part of this phase.

## Implemented test-only boundary

The employee form selects a fixed synthetic GCash or BPI fixture. The server rejects arbitrary account fields and encrypts a synthetic identifier using AES-256-GCM with employee and destination IDs as associated data. Creation and submission require development or test mode. The migration stores metadata, ciphertext, immutable history and a notification relation. `PAYROLL_DESTINATION_ENCRYPTION_KEY` must be provisioned outside source control as 32 random bytes encoded as 64 hexadecimal characters. The application fails closed when it is absent or invalid.

The existing payout adapter is unchanged and does not read these destinations. The current implementation has one encryption key version and no key rotation or recovery workflow. Secure employee-entered destination data, destination verification against real provider requirements and provider payout integration require a separate phase and security review.

## Key backup, recovery and rotation

- Store an encrypted backup of the exact 32-byte key in an approved secret manager separate from the application host and database. Restrict access to designated operators, record access and retain the key for as long as any ciphertext or backup encrypted with it must be recovered. The local ignored environment file is not a backup.
- Back up the database and key under coordinated retention policies. Test restoration into an isolated development environment using synthetic records, and verify authentication and decryption before relying on the backup. Never place key material in source control, logs, tickets or test output.
- If the key is lost, the existing ciphertext cannot be recovered from the database alone. Restore the matching key from its protected backup. If no backup exists, treat those values as unrecoverable and establish a separately approved recovery process.
- Do not simply replace the configured key: existing ciphertext will become unreadable. Rotation requires an independently reviewed implementation that identifies key versions, retains the old key during migration, decrypts and re-encrypts each record with fresh nonces, verifies the results, and supports recovery from interruption before the old key is retired. That implementation does not yet exist.
- No independent key backup, restore exercise, secret-manager policy or rotation workflow was verified during this acceptance check. Only synthetic fixtures are supported in this phase.
- The current development key is in the ignored API `.env.local` file, with Windows access restricted to the local owner, SYSTEM and Administrators. The running Docker container receives the key as an environment variable, so Docker daemon access also permits access to it. The restricted local file is an operational configuration, not an independent backup or a managed production secret.
