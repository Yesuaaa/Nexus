# Phase 5.9.1 migration provenance disposition

The local persistent ledger contains seven checksums whose source bytes have not been recovered. Git, reflog, available copies and common line-ending variants were searched during Phase 5.8.3.1. The inspected physical catalog matched the clean database for relevant objects. That comparison establishes current object behavior and does not establish historical SQL or data effects. Other persistent environments have not been inventoried.

| Migration                                 | Local ledger checksum                                              | Available source checksum                                          | Introducing commit |
| ----------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------ |
| `20261123150000_workspace_kanban_columns` | `4c68f89d34c7bfc0d616cf98c9254b9f69a3f84a0a39d272708b37cf8f5851e6` | `7ded817228b692ad3394e8281b9da2e1db85ac6e6a9aecc4005497d8d9aae949` | `ebecce79`         |
| `20261124120000_billing_core`             | `43827f132fcff07268943114602e0cbc8e73bd06826641fcec609141fccb8eb0` | `79800dbd21a08c33a2dd8139bd7da1ceace08c2041b2de96a885f34436f1e258` | `7fbf2b27`         |
| `20261124140000_billing_expenses`         | `10966379bda6f30bf4cf1b5475153801e65d62e8a375636218af041e858abbda` | `3f37856a730f4f804135839c4eb91df7d842c30759df07cf1838e5becb02b399` | `7fbf2b27`         |
| `20261124150000_billing_configuration`    | `b2492344de0f856d338ceccc15a641fb22dccbe33b8b67ac85c39a0c2ef8b0f1` | `6db3aaa1e82e2310c705a1b0c1e96a44cbf5a5cc9658ace00352ea425b3ef1bb` | `7fbf2b27`         |
| `20261202120000_invoice_sandbox_checkout` | `a0438c87d2bf2f54099fa3c76c9c20e8bf131332f14aa28cae6327685015430b` | `14ed38f684839edba0cc34cab33b799f9b84995d7b3e0cf354c4fc8837bb8c36` | `6b000225`         |
| `20261202130000_invoice_delivery`         | `e6520e0834c41e10caafe4f5bc84629bdfba87b36b4efbb5a648b0f0496c98eb` | `d6fa8560b5ab4479ae40050755e984d1d62b460b0ac1d860bc322759ebf9eb9b` | `338f8acb`         |
| `20261202140000_recurring_invoice_drafts` | `6ea079399aa6a688e11afdbbaf369e950e202a021535a6bb28ae13d77c7c256c` | `ca89140928e22a520f42d0586b00ca34414006ba371069b2dd2cfc80130d1652` | `119aaeb9`         |

## Release-owner acceptance register

| ID    | Current effect checked                             | Disposition and remaining evidence                                                                         |
| ----- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| MI-01 | Kanban columns and assignment foreign key.         | Unresolved provenance. Review task history and obtain the deployed artifact or accept the named exception. |
| MI-02 | Invoice and payment foundations, decimal and keys. | Unresolved release risk. Review historical invoice and payment invariants before accepting.                |
| MI-03 | Expenses and actor links.                          | Unresolved release risk. Reconcile historic expense data before accepting.                                 |
| MI-04 | Billing defaults and methods.                      | Unresolved provenance. Check original configuration seeding and accept or recover source.                  |
| MI-05 | Sandbox checkout constraints and uniqueness.       | Unresolved provenance. Verify historical test payment separation.                                          |
| MI-06 | Invoice delivery and reminder keys.                | Unresolved provenance. Review delivery history and preserve records.                                       |
| MI-07 | Recurring schedules and cycle keys.                | Unresolved provenance. Review historic cycle creation and duplicate cycles.                                |

Each item was applied to local nexus_dev. Its original source is unverified and its deployment history elsewhere is unknown. Release owners must decide acceptance for each affected target after reviewing evidence. No ledger changes or historical source replacements are proposed.

[Existing discrepancy register](billing-finance-migration-discrepancy-register.md)
