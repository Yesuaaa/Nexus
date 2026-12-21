# Service defects register

Confirmed observations on the approved branch. All are open. SVC identifiers are program aliases. Existing issue IDs remain authoritative. P1 warrants priority review for data loss or operational access. P2 affects an important but bounded operation or display. No changes to application behavior were made.

## SVC-DEF-001 · Request Inbox deletion · P1

PG-057 T021 V097 A083–A084. A second session committed a message after eligibility was read. Delete returned 204. The request disappeared, messageRequestId became null and one successful deletion audit persisted. A linked message must prevent removal.

Evidence in native057.txt · SVC-N057D. Make the relationship and eligibility decision atomic through commit. Reject a conflicting removal and preserve the request, message link and audit history. Repeat V097 on PostgreSQL with two sessions. Require 409, original IDs and zero delete success audits. Include rollback, unrelated records, invoice, workflow and concurrent acceptance controls.

## SVC-DEF-002 · Staff assignment validation · P1

TODO-035 · PG-063 T022 V165 and supporting V164. Invalid Project and Staff submissions left focus on an aria-hidden native select with 1px height. The visible control was unfocused. Validation text appeared without a write.

Evidence in focus.txt · hold63.txt · SVC-FOCUS. Focus the visible invalid combobox and associate its accessible error. Keep the draft intact. For both entry points confirm the actual focused control is visible, keyboard operable and named, the error is announced and there is no mutation until corrected. Verify retry and Escape at 390, 559, 560, 767, 768 and 1440.

## SVC-DEF-003 · Department overview routing columns · P2

PG-022-F008-A001-T019. At 640 CSS pixels Head, Teams and Services are visible. Created is visible at 1024. The approved page specification hides them through those widths.

Evidence in widths.txt · support.txt · SVC-WIDTH. Apply the documented inclusive thresholds or have the owner supersede the layout contract. Preserve row identity and accessible service counts. Use real header widths at 390, 560, 561, 640, 641, 1024 and 1025. Require hidden through the approved cutoff and visible above. Measure actual gap stacking on the grid.

## SVC-DEF-004 · Department staffing picker · P2

PG-021-D-001 · PG-021-F001-A015-T001. The detail already lists qa-current. An intentionally stale candidate page returned it again. One Assign Current member button appeared where zero were required. No duplicate database membership was established.

Evidence in members.txt · department-member-workflows.spec.ts:154. Exclude existing IDs when rendering eligible assignments. Preserve the server membership guard. Reintroduce the known member on both candidate pages, after retry and on late response. Require zero assign controls for that ID and exactly one for each eligible peer. Verify a repeated direct assignment cannot add membership twice.

## Attribution and limits

- SVC-DEF-001 has independent writer, transaction and final-state evidence. The count of related messages in apps/api/src/features/request-inbox/request-inbox.service.ts around lines 289–313 is read before the audit. The final delete predicate checks ID, accepted department and status only. The trace proves one committed interleaving. V098 and the invoice control passed. The failed parent and child are one defect.
- SVC-DEF-002 is visible in the activeElement diagnostics of both probes. apps/web/src/components/ui/form.tsx:62 calls control.focus. Compare the named triggers in workload/pages/workload-page.tsx. Deliberately paced menu operations succeeded. Historical fast keyboard failures alone cannot diagnose a missing control.
- SVC-DEF-003 concerns only the columns. The current Gaps block uses grid at department-overview-page.tsx:278–284. The older flex-direction assertion cannot decide visual stacking. Keep that separate expectation open.
- SVC-DEF-004 is a UI consistency defect using a deliberately stale option response. See manage-members-drawer.tsx around line 1550. The window under test is the department picker used to maintain eligible staff. General employee administration is excluded.

## Findings requiring separate treatment

Retain PG-016-D-001, PG-004-D-001, PG-021-D-002 and PG-021-D-003 in their original files. Current outcomes and differences are in the coverage report. Historical request sort PG-057 T006 V035 and PG-044 T004 17.9/20 both passed their present tests. This does not close the historical records.

The added CLIENT_REVIEW state, staffChatId and deliverablePaymentRequired fields, richer summary counts, changed delivery state and settlement-gated file reads are contract or fixture discrepancies. Isolated 403 responses in historical owner fixtures do not establish that paid owners are denied. Unexpected redirect destinations, timeouts and changed accessible names require specific attribution. See the execution report for separate evidence by case. No new unrestricted security or performance assessment was conducted.
