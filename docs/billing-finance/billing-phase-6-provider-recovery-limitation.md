# Phase 6: checkout recovery limitation

Checkout creation sends a provider request before the local transaction commits. If the provider creates a session but the response is lost or the local transaction fails, the session may exist without a saved local association. The current code does not establish a durable recovery identity for that failure boundary.

This is a production-readiness limitation, not evidence that a duplicate charge occurred. Before activation, verify Xendit's current session idempotency and lookup behavior with the provider and design a durable recovery protocol and tests. Do not retry blindly or infer payment recognition from an unverified event. Existing server-side verification, locks, unique constraints and exception handling must remain in force.

Cash Planning reads invoice, payroll, vendor and remittance sources independently. A single cross-source snapshot during concurrent changes is not established by the current implementation. Do not interpret a mixed-time forecast as a transactionally consistent ledger snapshot; verify the relevant interleavings before deciding whether a coordinated snapshot is necessary.
