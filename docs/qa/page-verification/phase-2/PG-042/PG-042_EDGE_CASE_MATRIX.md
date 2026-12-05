# PG-042 edge-case matrix

All scenarios are planned. Boundaries are attached to the owning case and assertion atoms in the inventory. Additional error, concurrency and revocation scenarios are in the case matrix.

| Case / atom family        | Boundary                              | Expected                                                                                                                                                                                                   |
| ------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG-042-T004 / PG-042-B004 | Exact validated errors                | Retain six 400 assertions; additionally compare each exact error string and absence of data, count and stack                                                                                               |
| PG-042-T006 / PG-042-B006 | Snapshot and literal search           | Four exact filter combinations each return only the known operation and original actor name; three literal wildcard queries match zero; private markers absent                                             |
| PG-042-T008 / PG-042-B008 | Retention reader and purge            | Explicit exact-cutoff purge retains row; aged row excluded despite older from; purge removes that row                                                                                                      |
| PG-042-T012 / PG-042-B012 | Scalar, date and page partitions      | Length 80 accepted, 81 rejected; unknown/repeated filters 400; page 1 and 100000 accepted, 100001 rejected; exact from/to inclusive; future upper bound clamped                                            |
| PG-042-T013 / PG-042-B013 | Rows rather than correlation groups   | 26 eligible rows with shared trace and controlled timestamps, exact 25+1 count/order by timestamp then ID; out-of-range page clamps to 2; empty query clamps to 1                                          |
| PG-042-T015 / PG-042-B015 | Change normalization and descriptions | Independently test accepted label/status/count/boolean/MIME and invalid or unknown exclusions; exact descriptions for task, milestone, lead and review events; known and unknown incident templates        |
| PG-042-T019 / PG-042-B019 | Rolling filters and pagination        | Frozen clock; default from omitted, 24/168 explicit, all sent filters combine; page-two to page-one after filter with drawer dismissed; no hidden event or identity UI                                     |
| PG-042-T024 / PG-042-B024 | Keyboard and modal boundaries         | At 390, 767, 768 and 1440 individually keyboard-operate all filters, tab and activate View, close by Escape, verify focus return and keyboard pagination; separate modal dismissal before changing filters |
| PG-042-T031 / PG-042-B031 | Cross-request paging window           | Decide live offset semantics versus a pinned traversal under concurrent insertion/expiry; intra-response snapshot is independent                                                                           |

For native ties, seed distinct lexically ordered IDs at one exact PostgreSQL timestamp and compare arrays directly. Account roles with both mocked frontend grants test the role guard independently of grant omission. PostgreSQL role grants are derived from active role; unsupported grant combinations stay in the route-policy fixture. No gesture is attempted behind an open modal. At each of 390/767/768/1440, use the same keyboard filter, pagination, row open, Escape and focus checks independently.

## Additional boundary rows

| Case / atom family | Fixture boundary                                                               | Expected                                                                    |
| ------------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| T001 / B001        | Remove each grant separately with role constant; then vary role and inactivity | Only active fixture SUPERADMIN with both grants can enter                   |
| T011 / B011        | Valid token with separately revoked, expired, inactive or archived owner       | 401 for each invalid session; distinct valid lower-role or Head account 403 |
| T014 / B014        | Same reader with fresh versus stale lastActiveAt                               | No protected rows changed; only documented stale session touch permitted    |
| T018 / B018        | Eligible project operation 500 versus ordinary 4xx or unrelated request        | One bounded incident only for eligible failure with request context         |
| T021 / B021        | Supersede an observed in-flight search while settled result exists             | Signal and rejected fetch observed, latest rows and count retained          |
| T022 / B022        | Deliver old response after newer response accepted                             | Diagnostic delivery observed and no old table/footer/drawer state           |
| T023 / B023        | Background 500 followed by 403                                                 | First retains settled rows, second removes visible history                  |
| T028 / B028        | Tied row timestamps, writer commit and rollback between count and rows         | Held total and ordered page stay fixed; fresh page reflects only commit     |
