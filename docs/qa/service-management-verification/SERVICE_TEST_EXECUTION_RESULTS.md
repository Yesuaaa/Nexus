# Service execution results

508 cases. 339 PASS, 113 FAIL, 0 PARTIAL, 0 BLOCKED, 0 NOT RUN, 56 DEFERRED.

656 registered mandatory predicates. 483 PASS, 117 FAIL, 0 PARTIAL, 0 BLOCKED, 0 NOT RUN, 56 DEFERRED.

1554 required runtime selections. 1423 PASS, 131 FAIL, 0 PARTIAL, 0 BLOCKED, 0 NOT RUN, 0 DEFERRED.

See [case register](SERVICE_TEST_CASE_REGISTER.md), [assertion outcomes](evidence/assertions.tsv), [variant outcomes](evidence/variants.tsv) and [failed observations](evidence/failed-observations.tsv). The failure table links every unsuccessful selection to diagnostics. It triages the first observable difference. Read the full referenced log for compound errors and remaining steps. A failed composite does not give credit for later actions.

## Invocation record

[Command ledger](evidence/commands.txt), [PowerShell and driver invocations](evidence/orchestration.txt), [historical index](evidence/history.txt) and integrity.json bind the evidence. Run labels match the text logs below. Working directories were disposable. Browser and native driver snapshots capture environment flags and setup. The original tracked runners and test specifications are identified by the baseline Git tree. SVC-L uses the new test file whose final digest is recorded separately. Only formatting changed after its direct run.

| Log                                                       | Runner total | Passed | Failed | Exit |
| --------------------------------------------------------- | ------------ | ------ | ------ | ---- |
| [unit](evidence/unit.txt)                                 | 100          | 99     | 1      | 1    |
| [unitFix](evidence/unitFix.txt)                           | 4            | 4      | 0      | 0    |
| [unitMore](evidence/unitMore.txt)                         | 5            | 5      | 0      | 0    |
| [api](evidence/api.txt)                                   | 631          | 627    | 4      | 1    |
| [extraApi](evidence/extraApi.txt)                         | 331          | 323    | 8      | 1    |
| [flow](evidence/flow.txt)                                 | 6            | 6      | 0      | 0    |
| [linkedBrowser](evidence/linkedBrowser.txt)               | 6            | 6      | 0      | 0    |
| [native057](evidence/native057.txt)                       | 19           | 17     | 2      | 1    |
| [native058](evidence/native058.txt)                       | 9            | 9      | 0      | 0    |
| [native059](evidence/native059.txt)                       | 12           | 12     | 0      | 0    |
| [native060](evidence/native060.txt)                       | 10           | 10     | 0      | 0    |
| [native061](evidence/native061.txt)                       | 3            | 3      | 0      | 0    |
| [native063-Assignment](evidence/native063-Assignment.txt) | 5            | 5      | 0      | 0    |
| [native063-Capacity](evidence/native063-Capacity.txt)     | 4            | 4      | 0      | 0    |
| [native063-Read](evidence/native063-Read.txt)             | 4            | 4      | 0      | 0    |
| [core](evidence/core.txt)                                 | 173          | 134    | 39     | 1    |
| [support](evidence/support.txt)                           | 135          | 85     | 50     | 1    |
| [related](evidence/related.txt)                           | 103          | 82     | 21     | 1    |
| [management](evidence/management.txt)                     | 32           | 21     | 11     | 1    |
| [members](evidence/members.txt)                           | 7            | 4      | 3      | 1    |
| [widths](evidence/widths.txt)                             | 7            | 3      | 4      | 1    |
| [helpers](evidence/helpers.txt)                           | 8            | 7      | 1      | 1    |
| [decisions](evidence/decisions.txt)                       | 1            | 0      | 1      | 1    |
| [stable](evidence/stable.txt)                             | 9            | 7      | 2      | 1    |
| [recovered](evidence/recovered.txt)                       | 4            | 3      | 1      | 1    |
| [real057](evidence/real057.txt)                           | 1            | 0      | 1      | 1    |
| [warm057](evidence/warm057.txt)                           | 1            | 1      | 0      | 0    |
| [real058](evidence/real058.txt)                           | 1            | 1      | 0      | 0    |
| [real058t](evidence/real058t.txt)                         | 1            | 1      | 0      | 0    |
| [real059](evidence/real059.txt)                           | 1            | 0      | 1      | 1    |
| [warm059](evidence/warm059.txt)                           | 1            | 1      | 0      | 0    |
| [real059t](evidence/real059t.txt)                         | 1            | 1      | 0      | 0    |
| [real060](evidence/real060.txt)                           | 1            | 1      | 0      | 0    |
| [real061](evidence/real061.txt)                           | 1            | 1      | 0      | 0    |
| [real063](evidence/real063.txt)                           | 1            | 1      | 0      | 0    |
| [pg017](evidence/pg017.txt)                               | 1            | 1      | 0      | 0    |
| [transport61](evidence/transport61.txt)                   | 1            | 1      | 0      | 0    |
| [keys](evidence/keys.txt)                                 | 24           | 18     | 6      | 1    |
| [unassign](evidence/unassign.txt)                         | 6            | 6      | 0      | 0    |
| [focus](evidence/focus.txt)                               | 2            | 0      | 2      | 1    |
| [hold63](evidence/hold63.txt)                             | 3            | 0      | 3      | 1    |
| [mobile](evidence/mobile.txt)                             | 39           | 39     | 0      | 0    |

Runner rows are deliberately non-additive. Node counts parent failures. Native PostgreSQL produced 66 tests with 64 passing and one failed child plus its parent. Browser counts include supporting checks, conditional branches and isolated replays. Case scoring uses terminal selections once per required condition, excludes unrelated siblings and retains distinct cold and warm observations. The isolated PAID and UNPAID legacy file controls still need reconciliation. The Android count comes from individual host test records in [android.txt](evidence/android.txt).

## Execution exceptions and retries

- Initial sandbox subprocess errors and package-manager locks were environmental. See unitSandbox, apiSandbox and mobileSandbox. The first web mirror missed the shared module registry. Restoring that dependency allowed all four approval checks to run in unitFix. The test-specific staging also supplied the referenced project image module. A missing integration runner was repaired in a disposable copy for pg017.
- Earlier flow1 and flow2 failed fixture validation for package recommendation and preferred specialist. flow3 exposed the required plan prerequisite. flow4 predates L05. Only flow and linkedBrowser score. All temporary values were synthetic.
- rewrite060 and rewrite061 encountered process or listener restrictions. retry060 stopped during route warmup. real060 and real061 have explicit listener checks and correlated readbacks. PG-058 T015, PG-059 T024, PG-061 T016 and PG-052 T019 have separate fixture-specific results. Earlier errors remain in the suite logs.
- The mock configuration fixed the base URL to 5273. The end of the support suite interrupted the last registrations in two other groups. The final nine project selections and four affected chat and client selections used unchanged expectations on dedicated Next listeners at 5299 and 5297. See stable and recovered for scored observations. See management and related for the original URL mismatches and connection refusals.
- real057 persisted acceptance before the cold chat handoff timed out. warm057 completed the retained checks after preloading routes. real059 rejected two additional summary fields. The supplemental run compares those fields independently. metric1 incorrectly combined accessible and visual text. See [supplemental difference](evidence/supplement.diff.txt) and warm059. No failed original contract was changed to PASS.
- The PG-063 held request was separately observed in stub63 and hold63. Menu timing and missing focus are separate. keys initially used the wrong punctuation for the confirmation title. unassign repeats those six widths using the actual title. The paced keyboard paths do not satisfy the fast original tests.
- The raw suite and gate outcomes remain qualified. A passing authenticated API check does not establish frontend admission. An intercepted browser mutation does not prove persistence. Assertions about unchanged records cover only explicitly compared rows or tables.

## Case disposition

| ID                               | Status   | Selections passed / required | Primary evidence            |
| -------------------------------- | -------- | ---------------------------- | --------------------------- |
| SVC-T001                         | PASS     | 9 / 9                        | api.txt                     |
| SVC-T002                         | PASS     | 8 / 8                        | api.txt                     |
| SVC-T003                         | PASS     | 3 / 3                        | api.txt                     |
| SVC-T004                         | PASS     | 58 / 58                      | api.txt                     |
| SVC-T005                         | PASS     | 21 / 21                      | api.txt                     |
| SVC-T006                         | PASS     | 3 / 3                        | api.txt                     |
| SVC-T007                         | PASS     | 6 / 6                        | api.txt                     |
| SVC-T008                         | PASS     | 9 / 9                        | api.txt                     |
| SVC-T009                         | PASS     | 3 / 3                        | api.txt                     |
| SVC-T010                         | PASS     | 17 / 17                      | api.txt                     |
| SVC-T011                         | PASS     | 38 / 38                      | api.txt                     |
| SVC-T012                         | PASS     | 20 / 20                      | api.txt                     |
| SVC-T013                         | PASS     | 8 / 8                        | api.txt                     |
| SVC-T014                         | PASS     | 14 / 14                      | api.txt                     |
| SVC-T015                         | PASS     | 5 / 5                        | api.txt                     |
| SVC-T016                         | PASS     | 34 / 34                      | api.txt                     |
| SVC-T017                         | PASS     | 7 / 7                        | api.txt                     |
| SVC-T018                         | PASS     | 23 / 23                      | api.txt                     |
| SVC-T019                         | PASS     | 24 / 24                      | api.txt                     |
| SVC-T020                         | PASS     | 7 / 7                        | api.txt                     |
| SVC-T021                         | PASS     | 50 / 50                      | api.txt                     |
| SVC-T022                         | PASS     | 47 / 47                      | api.txt                     |
| SVC-T023                         | PASS     | 10 / 10                      | api.txt                     |
| SVC-T024                         | PASS     | 12 / 12                      | api.txt                     |
| SVC-T025                         | FAIL     | 0 / 1                        | api.txt                     |
| SVC-T026                         | FAIL     | 0 / 1                        | api.txt                     |
| SVC-T027                         | PASS     | 11 / 11                      | api.txt                     |
| SVC-T028                         | FAIL     | 0 / 1                        | api.txt                     |
| SVC-T029                         | PASS     | 14 / 14                      | api.txt                     |
| SVC-T030                         | FAIL     | 0 / 1                        | api.txt                     |
| SVC-T031                         | PASS     | 6 / 6                        | api.txt                     |
| SVC-T032                         | PASS     | 15 / 15                      | api.txt                     |
| SVC-T033                         | PASS     | 66 / 66                      | api.txt                     |
| SVC-T034                         | PASS     | 7 / 7                        | api.txt                     |
| SVC-T035                         | PASS     | 16 / 16                      | api.txt                     |
| SVC-T036                         | PASS     | 21 / 21                      | extraApi.txt                |
| SVC-T037                         | PASS     | 9 / 9                        | extraApi.txt                |
| SVC-T038                         | PASS     | 8 / 8                        | extraApi.txt                |
| SVC-T039                         | FAIL     | 0 / 3                        | extraApi.txt                |
| SVC-T040                         | PASS     | 140 / 140                    | extraApi.txt                |
| SVC-T041                         | FAIL     | 6 / 7                        | extraApi.txt                |
| SVC-T042                         | PASS     | 25 / 25                      | extraApi.txt                |
| SVC-T043                         | PASS     | 9 / 9                        | extraApi.txt                |
| SVC-T044                         | PASS     | 29 / 29                      | extraApi.txt                |
| SVC-T045                         | PASS     | 23 / 23                      | extraApi.txt                |
| SVC-T046                         | PASS     | 6 / 6                        | extraApi.txt                |
| SVC-T047                         | FAIL     | 0 / 1                        | extraApi.txt                |
| SVC-T048                         | FAIL     | 5 / 6                        | extraApi.txt                |
| SVC-T049                         | PASS     | 7 / 7                        | unit.txt                    |
| SVC-T050                         | PASS     | 24 / 24                      | unit.txt                    |
| SVC-T051                         | PASS     | 8 / 8                        | unit.txt                    |
| SVC-T052                         | PASS     | 3 / 3                        | unit.txt                    |
| SVC-T053                         | PASS     | 10 / 10                      | unit.txt                    |
| SVC-T054                         | PASS     | 5 / 5                        | unit.txt                    |
| SVC-T055                         | PASS     | 39 / 39                      | unit.txt                    |
| SVC-T056                         | PASS     | 4 / 4                        | unitFix.txt                 |
| SVC-T057                         | PASS     | 4 / 4                        | unitMore.txt                |
| SVC-L01                          | PASS     | 2 / 2                        | flow.txt, linkedBrowser.txt |
| SVC-L02                          | PASS     | 2 / 2                        | flow.txt, linkedBrowser.txt |
| SVC-L03                          | PASS     | 2 / 2                        | flow.txt, linkedBrowser.txt |
| SVC-L04                          | PASS     | 2 / 2                        | flow.txt, linkedBrowser.txt |
| SVC-L05                          | PASS     | 2 / 2                        | flow.txt, linkedBrowser.txt |
| SVC-N057A                        | PASS     | 2 / 2                        | native057.txt               |
| SVC-N057B                        | PASS     | 6 / 6                        | native057.txt               |
| SVC-N057D                        | FAIL     | 0 / 1                        | native057.txt               |
| SVC-N057E                        | PASS     | 5 / 5                        | native057.txt               |
| SVC-N058                         | PASS     | 7 / 7                        | native058.txt               |
| SVC-N059                         | PASS     | 9 / 9                        | native059.txt               |
| SVC-N060                         | PASS     | 7 / 7                        | native060.txt               |
| SVC-N061                         | PASS     | 2 / 2                        | native061.txt               |
| SVC-N063R                        | PASS     | 2 / 2                        | native063-Read.txt          |
| SVC-N063C                        | PASS     | 3 / 3                        | native063-Capacity.txt      |
| SVC-N063A                        | PASS     | 3 / 3                        | native063-Assignment.txt    |
| SVC-RREAL057                     | FAIL     | 0 / 1                        | real057.txt                 |
| SVC-RWARM057                     | PASS     | 1 / 1                        | warm057.txt                 |
| SVC-RREAL058                     | PASS     | 1 / 1                        | real058.txt                 |
| SVC-RREAL059                     | FAIL     | 0 / 1                        | real059.txt                 |
| SVC-RWARM059                     | PASS     | 1 / 1                        | warm059.txt                 |
| SVC-RREAL060                     | PASS     | 1 / 1                        | real060.txt                 |
| SVC-RREAL061                     | PASS     | 1 / 1                        | real061.txt                 |
| SVC-RREAL063                     | PASS     | 1 / 1                        | real063.txt                 |
| SVC-RPG017                       | PASS     | 1 / 1                        | pg017.txt                   |
| SVC-B001                         | FAIL     | 0 / 2                        | core.txt                    |
| SVC-B002                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B003                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B004                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B005                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B006                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B007                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B008                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B009                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B010                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B011                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B012                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B013                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B014                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B015                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B016                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B017                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B018                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B019                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B020                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B021                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B022                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B023                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B024                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B025                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B026                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B027                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B028                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B029                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B030                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B031                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B032                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B033                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B034                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B035                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B036                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B037                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B038                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B039                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B040                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B041                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B042                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B043                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B044                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B045                         | PASS     | 1 / 1                        | real058t.txt                |
| SVC-B046                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B047                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B048                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B049                         | FAIL     | 0 / 2                        | core.txt                    |
| SVC-B050                         | FAIL     | 1 / 2                        | core.txt                    |
| SVC-B051                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B052                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B053                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B054                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B055                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B056                         | FAIL     | 0 / 2                        | core.txt                    |
| SVC-B057                         | FAIL     | 0 / 2                        | core.txt                    |
| SVC-B058                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B059                         | PASS     | 4 / 4                        | core.txt                    |
| SVC-B060                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B061                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B062                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B063                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B064                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B065                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B066                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B067                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B068                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B069                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B070                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B071                         | PASS     | 3 / 3                        | core.txt                    |
| SVC-B072                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B073                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B074                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B075                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B076                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B077                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B078                         | PASS     | 1 / 1                        | real059t.txt                |
| SVC-B079                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B080                         | PASS     | 9 / 9                        | core.txt                    |
| SVC-B081                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B082                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B083                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B084                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B085                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B086                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B087                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B088                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B089                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B090                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B091                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B092                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B093                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B094                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B095                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B096                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B097                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B098                         | PASS     | 1 / 1                        | transport61.txt             |
| SVC-B099                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B100                         | FAIL     | 1 / 2                        | core.txt                    |
| SVC-B101                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B102                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B103                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B104                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B105                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B106                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B107                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B108                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B109                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B110                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B111                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B112                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B113                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B114                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B115                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B116                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B117                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B118                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B119                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B120                         | PASS     | 2 / 2                        | core.txt                    |
| SVC-B121                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B122                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B123                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B124                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B125                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B126                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B127                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B128                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B129                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B130                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B131                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B132                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B133                         | FAIL     | 0 / 1                        | core.txt                    |
| SVC-B134                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B135                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-B136                         | PASS     | 1 / 1                        | core.txt                    |
| SVC-P137                         | FAIL     | 0 / 2                        | support.txt                 |
| SVC-P138                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P139                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P140                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P141                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P142                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P143                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P144                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P145                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P146                         | PASS     | 3 / 3                        | support.txt                 |
| SVC-P147                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P148                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P149                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P150                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P151                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P152                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P153                         | FAIL     | 0 / 2                        | support.txt                 |
| SVC-P154                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P155                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P156                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P157                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P158                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P159                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P160                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P161                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P162                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P163                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P164                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P165                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P166                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P167                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P168                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P169                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P170                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P171                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P172                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P173                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P174                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P175                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P176                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P177                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P178                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P179                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P180                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P181                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P182                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P183                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P184                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P185                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P186                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P187                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P188                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P189                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P190                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P191                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P192                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P193                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P194                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P195                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P196                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P197                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P198                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P199                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P200                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P201                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P202                         | FAIL     | 0 / 1                        | decisions.txt               |
| SVC-P203                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P204                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P205                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P206                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P207                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P208                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P209                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P210                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P211                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P212                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P213                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P214                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P215                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P216                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P217                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P218                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P219                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P220                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P221                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P222                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P223                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P224                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P225                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P226                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P227                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P228                         | FAIL     | 0 / 1                        | support.txt                 |
| SVC-P229                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P230                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P231                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P232                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P233                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P234                         | PASS     | 4 / 4                        | support.txt                 |
| SVC-P235                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P236                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P237                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P238                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P239                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P240                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P241                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P242                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P243                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P244                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P245                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P246                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P247                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P248                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P249                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P250                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P251                         | PASS     | 2 / 2                        | support.txt                 |
| SVC-P252                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P253                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-P254                         | PASS     | 1 / 1                        | support.txt                 |
| SVC-X255                         | PASS     | 4 / 4                        | related.txt                 |
| SVC-X256                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X257                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X258                         | FAIL     | 0 / 1                        | related.txt                 |
| SVC-X259                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X260                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X261                         | FAIL     | 0 / 1                        | related.txt                 |
| SVC-X262                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X263                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X264                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X265                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X266                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X267                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X268                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X269                         | FAIL     | 0 / 2                        | related.txt                 |
| SVC-X270                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X271                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X272                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X273                         | PASS     | 4 / 4                        | related.txt                 |
| SVC-X274                         | FAIL     | 0 / 1                        | related.txt                 |
| SVC-X275                         | FAIL     | 0 / 2                        | related.txt                 |
| SVC-X276                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X277                         | FAIL     | 0 / 2                        | related.txt                 |
| SVC-X278                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X279                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X280                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X281                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X282                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X283                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X284                         | PASS     | 3 / 3                        | related.txt                 |
| SVC-X285                         | FAIL     | 0 / 1                        | related.txt                 |
| SVC-X286                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X287                         | FAIL     | 0 / 1                        | related.txt                 |
| SVC-X288                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X289                         | FAIL     | 0 / 1                        | related.txt                 |
| SVC-X290                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X291                         | FAIL     | 0 / 1                        | related.txt                 |
| SVC-X292                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X293                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X294                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X295                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X296                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X297                         | FAIL     | 0 / 4                        | related.txt                 |
| SVC-X298                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X299                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X300                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X301                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X302                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X303                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X304                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X305                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X306                         | PASS     | 4 / 4                        | related.txt                 |
| SVC-X307                         | FAIL     | 7 / 8                        | related.txt, recovered.txt  |
| SVC-X308                         | PASS     | 2 / 2                        | related.txt                 |
| SVC-X309                         | PASS     | 1 / 1                        | recovered.txt               |
| SVC-X310                         | PASS     | 4 / 4                        | related.txt                 |
| SVC-X311                         | PASS     | 1 / 1                        | related.txt                 |
| SVC-X312                         | PASS     | 1 / 1                        | recovered.txt               |
| SVC-X313                         | PASS     | 1 / 1                        | recovered.txt               |
| SVC-G314                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G315                         | FAIL     | 0 / 1                        | management.txt              |
| SVC-G316                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G317                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G318                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G319                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G320                         | FAIL     | 0 / 1                        | management.txt              |
| SVC-G321                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G322                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G323                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G324                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G325                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G326                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G327                         | FAIL     | 0 / 1                        | management.txt              |
| SVC-G328                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G329                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G330                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G331                         | FAIL     | 0 / 1                        | management.txt              |
| SVC-G332                         | FAIL     | 0 / 1                        | management.txt              |
| SVC-G333                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G334                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G335                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G336                         | PASS     | 1 / 1                        | management.txt              |
| SVC-G337                         | PASS     | 1 / 1                        | stable.txt                  |
| SVC-G338                         | FAIL     | 0 / 1                        | stable.txt                  |
| SVC-G339                         | PASS     | 1 / 1                        | stable.txt                  |
| SVC-G340                         | FAIL     | 0 / 1                        | stable.txt                  |
| SVC-G341                         | PASS     | 1 / 1                        | stable.txt                  |
| SVC-G342                         | PASS     | 1 / 1                        | stable.txt                  |
| SVC-G343                         | PASS     | 1 / 1                        | stable.txt                  |
| SVC-G344                         | PASS     | 1 / 1                        | stable.txt                  |
| SVC-G345                         | PASS     | 1 / 1                        | stable.txt                  |
| SVC-J346                         | FAIL     | 0 / 1                        | members.txt                 |
| SVC-J347                         | FAIL     | 0 / 1                        | members.txt                 |
| SVC-J348                         | PASS     | 1 / 1                        | members.txt                 |
| SVC-J349                         | PASS     | 1 / 1                        | members.txt                 |
| SVC-J350                         | PASS     | 1 / 1                        | members.txt                 |
| SVC-J351                         | PASS     | 1 / 1                        | members.txt                 |
| SVC-J352                         | FAIL     | 0 / 1                        | members.txt                 |
| SVC-H353                         | PASS     | 1 / 1                        | helpers.txt                 |
| SVC-H354                         | PASS     | 1 / 1                        | helpers.txt                 |
| SVC-H355                         | PASS     | 2 / 2                        | helpers.txt                 |
| SVC-H356                         | FAIL     | 0 / 1                        | helpers.txt                 |
| SVC-H357                         | PASS     | 1 / 1                        | helpers.txt                 |
| SVC-H358                         | PASS     | 1 / 1                        | helpers.txt                 |
| SVC-H359                         | PASS     | 1 / 1                        | helpers.txt                 |
| SVC-KEYS                         | PASS     | 18 / 18                      | keys.txt                    |
| SVC-UNASSIGN                     | PASS     | 6 / 6                        | unassign.txt                |
| SVC-FOCUS                        | FAIL     | 0 / 2                        | focus.txt                   |
| SVC-WIDTH                        | FAIL     | 3 / 7                        | widths.txt                  |
| SVC-MBOOKINGJOURNEYTEST          | PASS     | 10 / 10                      | android.txt                 |
| SVC-MBOOKINGREPOSITORYTEST       | PASS     | 7 / 7                        | android.txt                 |
| SVC-MMOBILEREGRESSIONTEST        | PASS     | 7 / 7                        | android.txt                 |
| SVC-MWORKFLOWATTACHMENTTEST      | PASS     | 2 / 2                        | android.txt                 |
| SVC-MCLIENTPROJECTSVIEWMODELTEST | PASS     | 2 / 2                        | android.txt                 |
| SVC-MSERVICEICONSTEST            | PASS     | 1 / 1                        | android.txt                 |
| SVC-MREPOSITORIESTEST            | PASS     | 10 / 10                      | android.txt                 |
| SVC-D021-C001                    | DEFERRED | Decision                     | PG-021-C001                 |
| SVC-D022-C001                    | DEFERRED | Decision                     | PG-022-C001                 |
| SVC-D022-C002                    | DEFERRED | Decision                     | PG-022-C002                 |
| SVC-D042-C001                    | DEFERRED | Decision                     | PG-042-C001                 |
| SVC-D042-C002                    | DEFERRED | Decision                     | PG-042-C002                 |
| SVC-D042-C003                    | DEFERRED | Decision                     | PG-042-C003                 |
| SVC-D043-C001                    | DEFERRED | Decision                     | PG-043-C001                 |
| SVC-D043-C002                    | DEFERRED | Decision                     | PG-043-C002                 |
| SVC-D043-C003                    | DEFERRED | Decision                     | PG-043-C003                 |
| SVC-D043-C004                    | DEFERRED | Decision                     | PG-043-C004                 |
| SVC-D044-C001                    | DEFERRED | Decision                     | PG-044-C001                 |
| SVC-D044-C002                    | DEFERRED | Decision                     | PG-044-C002                 |
| SVC-D044-C003                    | DEFERRED | Decision                     | PG-044-C003                 |
| SVC-D048-C001                    | DEFERRED | Decision                     | PG-048-C001                 |
| SVC-D048-C002                    | DEFERRED | Decision                     | PG-048-C002                 |
| SVC-D048-C003                    | DEFERRED | Decision                     | PG-048-C003                 |
| SVC-D049-C001                    | DEFERRED | Decision                     | PG-049-C001                 |
| SVC-D049-C002                    | DEFERRED | Decision                     | PG-049-C002                 |
| SVC-D049-C003                    | DEFERRED | Decision                     | PG-049-C003                 |
| SVC-D050-C001                    | DEFERRED | Decision                     | PG-050-C001                 |
| SVC-D050-C002                    | DEFERRED | Decision                     | PG-050-C002                 |
| SVC-D050-C003                    | DEFERRED | Decision                     | PG-050-C003                 |
| SVC-D051-C001                    | DEFERRED | Decision                     | PG-051-C001                 |
| SVC-D051-C002                    | DEFERRED | Decision                     | PG-051-C002                 |
| SVC-D051-C003                    | DEFERRED | Decision                     | PG-051-C003                 |
| SVC-D051-C004                    | DEFERRED | Decision                     | PG-051-C004                 |
| SVC-D052-C001                    | DEFERRED | Decision                     | PG-052-C001                 |
| SVC-D052-C002                    | DEFERRED | Decision                     | PG-052-C002                 |
| SVC-D052-C003                    | DEFERRED | Decision                     | PG-052-C003                 |
| SVC-D053-C001                    | DEFERRED | Decision                     | PG-053-C001                 |
| SVC-D053-C002                    | DEFERRED | Decision                     | PG-053-C002                 |
| SVC-D053-C003                    | DEFERRED | Decision                     | PG-053-C003                 |
| SVC-D054-C001                    | DEFERRED | Decision                     | PG-054-C001                 |
| SVC-D055-C001                    | DEFERRED | Decision                     | PG-055-C001                 |
| SVC-D055-C002                    | DEFERRED | Decision                     | PG-055-C002                 |
| SVC-D057-C001                    | DEFERRED | Decision                     | PG-057-C001                 |
| SVC-D058-C001                    | DEFERRED | Decision                     | PG-058-C001                 |
| SVC-D058-C002                    | DEFERRED | Decision                     | PG-058-C002                 |
| SVC-D058-C003                    | DEFERRED | Decision                     | PG-058-C003                 |
| SVC-D059-C001                    | DEFERRED | Decision                     | PG-059-C001                 |
| SVC-D059-C002                    | DEFERRED | Decision                     | PG-059-C002                 |
| SVC-D059-C003                    | DEFERRED | Decision                     | PG-059-C003                 |
| SVC-D060-C001                    | DEFERRED | Decision                     | PG-060-C001                 |
| SVC-D060-C002                    | DEFERRED | Decision                     | PG-060-C002                 |
| SVC-D060-C003                    | DEFERRED | Decision                     | PG-060-C003                 |
| SVC-D061-C001                    | DEFERRED | Decision                     | PG-061-C001                 |
| SVC-D061-C002                    | DEFERRED | Decision                     | PG-061-C002                 |
| SVC-D063-C001                    | DEFERRED | Decision                     | PG-063-C001                 |
| SVC-D063-C002                    | DEFERRED | Decision                     | PG-063-C002                 |
| SVC-D063-C003                    | DEFERRED | Decision                     | PG-063-C003                 |
| SVC-D063-C004                    | DEFERRED | Decision                     | PG-063-C004                 |
| SVC-D016-F001-A008-T003          | DEFERRED | Decision                     | PG-016-F001-A008-T003       |
| SVC-D017-F001-A010-T002          | DEFERRED | Decision                     | PG-017-F001-A010-T002       |
| SVC-D047-T024                    | DEFERRED | Decision                     | PG-047-T024                 |
| SVC-D047-T025                    | DEFERRED | Decision                     | PG-047-T025                 |
| SVC-D047-T026                    | DEFERRED | Decision                     | PG-047-T026                 |
