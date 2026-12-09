# PG-062 existing test baseline

Read-only source inventory. No test selection was imported or run. Source line links provide the entire expression even when the index shows its first line. Where two cases share a selection the earlier/later lines keep their existing execution order.

| Ref | Source                                           | Registration and fixture semantics                                                                                                                                                                              |
| --- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | apps/api/tests/settings.test.ts                  | One node:test parent using startPgliteApp. Four legal actors created in one setup loop, sequential assertions with parallel patch Promise.all. Same parent shared by T002/T003/T004/T006.                       |
| S2  | apps/api/tests/settings-regression.test.ts       | One parent and three awaited nested subtests with per-subtest synthetic actors. Keep all three nested outcomes, the parent exit and iterations distinct. T007 maps first two nested checks. T008 extends third. |
| S3  | apps/web/e2e/settings/settings.spec.ts           | Four role shell registrations, four role appearance registrations, one USER replacement, two light/dark skin registrations. Role loops and fixtures retain their original conditions.                           |
| S4  | apps/web/e2e/settings/page-18-regression.spec.ts | Five Playwright registrations with isolated state factory. The responsive case has one selection with four internal iterations.                                                                                 |
| S5  | apps/web/e2e/settings/session-revocation.spec.ts | Two Playwright registrations with two contexts and shared mocked session state. 503 and 403 transient cases iterate within the second registration.                                                             |

No new credit from PG-026/027 auth, PG-055 timezone, or account-management password tests. apps/api/tests/features/users/account-password.test.ts is a neighboring administrative flow. Its role, reset and hash checks remain separate. Unsupported opt-in/live runs remain outside this plan. Browser originals keep all hooks and screenshots. In S3 lines 89–214 the first role loop executes desktop for each role; line 150 applies only to USER, line 152 only to internal roles. Lines 215–306 are the mobile continuation of each same role selection. Appearance loop lines 317–379 retains dynamically chosen role width; line 356 is USER only and line 361 internal only. Lines 382–440 are a USER same-context replacement. Lines 443–488 are desktop theme lanes, and 490 onward mobile theme lanes. S4 lines 318–331 execute all four widths and 332 onward is 390-only. S5 status-loop assertions inherit the applicable 503/403 iteration. No regrouping away from original registration or conditions.

The standalone anonymous leg of T010 is a supporting fresh-page check, separate from the original role loop. Existing page-18 test screenshots and attached geometry are retained as independent evidence identities. Parent success does not substitute for any skipped or unreached nested assertion.

## S1 source expression index

| Line | Original expression start                                                  | Case / iteration buckets       |
| ---- | -------------------------------------------------------------------------- | ------------------------------ |
| 7    | `test(`                                                                    | T002 V043–V046                 |
| 45   | `assert.equal(first.status, 200)`                                          | T002 V043–V046                 |
| 50   | `assert.equal(initial.preferences.appearance, "light")`                    | T002 V043–V046                 |
| 51   | `assert.equal(initial.sessions.length, 1)`                                 | T002 V043–V046                 |
| 52   | `assert.equal(initial.sessions[0]!.current, true)`                         | T002 V043–V046                 |
| 59   | `assert.equal(`                                                            | T003 V047–V048, T004 V049–V062 |
| 66   | `assert.deepEqual(saved.preferences, { ...prefs, appearance: "light" })`   | T003 V047–V048, T004 V049–V062 |
| 75   | `assert.equal((await setAppearance("dark")).status, 200)`                  | T003 V047–V048, T004 V049–V062 |
| 76   | `assert.deepEqual(await appearance(), { ...prefs, appearance: "dark" })`   | T003 V047–V048, T004 V049–V062 |
| 78   | `assert.equal(`                                                            | T003 V047–V048, T004 V049–V062 |
| 82   | `assert.deepEqual(await appearance(), { ...changed, appearance: "dark" })` | T003 V047–V048, T004 V049–V062 |
| 87   | `assert.deepEqual(`                                                        | T003 V047–V048, T004 V049–V062 |
| 91   | `assert.deepEqual(await appearance(), { ...prefs, appearance: "light" })`  | T003 V047–V048, T004 V049–V062 |
| 92   | `assert.equal((await setAppearance("dark")).status, 200)`                  | T003 V047–V048, T004 V049–V062 |
| 93   | `assert.equal((await appearance(other.token)).appearance, "light")`        | T003 V047–V048, T004 V049–V062 |
| 94   | `assert.equal((await setAppearance("system")).status, 400)`                | T003 V047–V048, T004 V049–V062 |
| 108  | `assert.equal(`                                                            | T003 V047–V048, T004 V049–V062 |
| 118  | `assert.equal(foreign.preferences.workflowNotifications, true)`            | T003 V047–V048, T004 V049–V062 |
| 119  | `assert.equal(`                                                            | T006 V073–V079                 |
| 146  | `assert.equal(`                                                            | T006 V073–V079                 |
| 151  | `assert.equal(current.device, "Windows · Chrome")`                         | T006 V073–V079                 |
| 152  | `assert.equal(`                                                            | T006 V073–V079                 |
| 156  | `assert.equal((await request(second.token, "/settings")).status, 401)`     | T006 V073–V079                 |
| 157  | `assert.equal(`                                                            | T006 V073–V079                 |
| 165  | `assert.equal((await request(actor.token, "/settings")).status, 200)`      | T006 V073–V079                 |
| 167  | `assert.equal(`                                                            | T006 V073–V079                 |
| 171  | `assert.equal((await request(third.token, "/settings")).status, 401)`      | T006 V073–V079                 |
| 172  | `assert.equal((await request(actor.token, "/settings")).status, 200)`      | T006 V073–V079                 |
| 174  | `assert.equal(`                                                            | T006 V073–V079                 |
| 179  | `assert.equal((await request(session.token, "/settings")).status, 401)`    | T006 V073–V079                 |
| 180  | `assert.equal(`                                                            | T006 V073–V079                 |
| 188  | `assert.equal((await request(other.token, "/settings")).status, 200)`      | T006 V073–V079                 |

## S2 source expression index

| Line | Original expression start                                       | Case / iteration buckets |
| ---- | --------------------------------------------------------------- | ------------------------ |
| 10   | `test(`                                                         | T007 V080–V081           |
| 66   | `assert.equal(Buffer.byteLength(oversizedPassword), 1025)`      | T007 V080–V081           |
| 68   | `assert.equal(`                                                 | T007 V080–V081           |
| 81   | `assert.equal(`                                                 | T007 V080–V081           |
| 98   | `assert.equal(`                                                 | T007 V080–V081           |
| 102  | `assert.equal(`                                                 | T007 V080–V081           |
| 119  | `assert.equal(Buffer.byteLength(exactMaximumPassword), 1024)`   | T007 V080–V081           |
| 121  | `assert.equal(`                                                 | T007 V080–V081           |
| 139  | `assert.equal(stored.passwordHash.startsWith("scrypt$"), true)` | T007 V080–V081           |
| 140  | `assert.equal(`                                                 | T007 V080–V081           |
| 144  | `assert.equal(`                                                 | T007 V080–V081           |
| 148  | `assert.equal(`                                                 | T007 V080–V081           |
| 152  | `assert.equal(`                                                 | T007 V080–V081           |
| 156  | `assert.equal(`                                                 | T007 V080–V081           |
| 173  | `assert.equal(login.status, 200)`                               | T007 V080–V081           |
| 177  | `assert.equal("passwordHash" in body.user, false)`              | T007 V080–V081           |
| 187  | `assert.equal(exactMinimumPassword.length, 12)`                 | T008 V082–V086           |
| 189  | `assert.equal(`                                                 | T008 V082–V086           |
| 203  | `assert.equal(`                                                 | T008 V082–V086           |
| 215  | `assert.equal(`                                                 | T008 V082–V086           |

## S3 source expression index

| Line | Original expression start                                                | Case / iteration buckets |
| ---- | ------------------------------------------------------------------------ | ------------------------ |
| 8    | `test(`                                                                  | T010 V088–V096           |
| 11   | `await page.setViewportSize({ width: 1440, height: 1000 })`              | T010 V088–V096           |
| 89   | `await expect(`                                                          | T010 V088–V096           |
| 92   | `await expect(`                                                          | T010 V088–V096           |
| 95   | `await expect(`                                                          | T010 V088–V096           |
| 100  | `await expect(`                                                          | T010 V088–V096           |
| 105  | `expect(topbar).not.toBeNull()`                                          | T010 V088–V096           |
| 106  | `expect(settingsMain).not.toBeNull()`                                    | T010 V088–V096           |
| 107  | `expect(`                                                                | T010 V088–V096           |
| 110  | `await page.screenshot({`                                                | T010 V088–V096           |
| 114  | `await expect(`                                                          | T010 V088–V096           |
| 123  | `await expect(`                                                          | T010 V088–V096           |
| 129  | `await expect(`                                                          | T010 V088–V096           |
| 135  | `await expect(`                                                          | T010 V088–V096           |
| 141  | `expect(items).toEqual(`                                                 | T010 V088–V096           |
| 151  | `await expect(billing).toHaveAttribute("href", "/billing-logs")`         | T010 V088–V096           |
| 155  | `await expect(page.getByRole("dialog")).toBeVisible()`                   | T010 V088–V096           |
| 156  | `await expect(`                                                          | T010 V088–V096           |
| 163  | `await expect(`                                                          | T010 V088–V096           |
| 166  | `await expect(`                                                          | T010 V088–V096           |
| 177  | `await page.screenshot({`                                                | T010 V088–V096           |
| 194  | `await expect.poll(() => state.preferences.timeZone).toBe("UTC")`        | T010 V088–V096           |
| 195  | `await expect(`                                                          | T010 V088–V096           |
| 198  | `await page.screenshot({`                                                | T010 V088–V096           |
| 204  | `await expect(`                                                          | T010 V088–V096           |
| 208  | `await expect(`                                                          | T010 V088–V096           |
| 211  | `await page.screenshot({`                                                | T010 V088–V096           |
| 215  | `await page.setViewportSize({ width: 390, height: 844 })`                | T010 V088–V096           |
| 226  | `await page.screenshot({`                                                | T010 V088–V096           |
| 231  | `expect(mobileMain?.x).toBeLessThan(20)`                                 | T010 V088–V096           |
| 232  | `expect(mobileMain?.width).toBeGreaterThanOrEqual(350)`                  | T010 V088–V096           |
| 234  | `expect(`                                                                | T010 V088–V096           |
| 240  | `await expect(`                                                          | T010 V088–V096           |
| 246  | `await page.screenshot({`                                                | T010 V088–V096           |
| 251  | `await expect(`                                                          | T010 V088–V096           |
| 254  | `await page.screenshot({`                                                | T010 V088–V096           |
| 259  | `expect(`                                                                | T010 V088–V096           |
| 279  | `await expect(`                                                          | T010 V088–V096           |
| 284  | `expect(changedPassword).toBe(false)`                                    | T010 V088–V096           |
| 291  | `await expect.poll(() => changedPassword).toBe(true)`                    | T010 V088–V096           |
| 293  | `await expect(`                                                          | T010 V088–V096           |
| 297  | `await expect(`                                                          | T010 V088–V096           |
| 301  | `await expect(page.getByRole("dialog")).toHaveCount(0)`                  | T010 V088–V096           |
| 302  | `await expect(page).toHaveURL(/\/settings/)`                             | T010 V088–V096           |
| 303  | `expect(changedPassword).toBe(true)`                                     | T010 V088–V096           |
| 304  | `expect(`                                                                | T010 V088–V096           |
| 312  | `test(`                                                                  | T011 V097–V105           |
| 317  | `await page.setViewportSize({`                                           | T011 V097–V105           |
| 326  | `expect(body).toEqual({ appearance: rejectSave ? "light" : "dark" })`    | T011 V097–V105           |
| 345  | `await expect(shell).toHaveAttribute("data-portal-appearance", "light")` | T011 V097–V105           |
| 347  | `await expect(`                                                          | T011 V097–V105           |
| 351  | `await expect(shell).toHaveAttribute("data-portal-appearance", "dark")`  | T011 V097–V105           |
| 352  | `await expect(shell).toHaveCSS("color-scheme", "dark")`                  | T011 V097–V105           |
| 353  | `await expect.poll(() => appearance).toBe("dark")`                       | T011 V097–V105           |
| 355  | `await expect(shell).toHaveAttribute("data-portal-appearance", "dark")`  | T011 V097–V105           |
| 357  | `await expect(`                                                          | T011 V097–V105           |
| 364  | `await expect(page).toHaveURL("/settings")`                              | T011 V097–V105           |
| 365  | `await expect(shell).toHaveAttribute("data-portal-appearance", "dark")`  | T011 V097–V105           |
| 369  | `await expect(`                                                          | T011 V097–V105           |
| 373  | `await expect(page.getByText("Couldn’t save appearance")).toBeVisible()` | T011 V097–V105           |
| 374  | `await expect(shell).toHaveAttribute("data-portal-appearance", "dark")`  | T011 V097–V105           |
| 376  | `await expect(shell).not.toHaveAttribute("data-portal-appearance")`      | T011 V097–V105           |
| 377  | `await expect(shell).toHaveCSS("color-scheme", "light")`                 | T011 V097–V105           |
| 382  | `test("switching accounts loads the next account appearance", async ({`  | T011 V097–V105           |
| 411  | `expect(route.request().postDataJSON().email).toBe(secondAccount.email)` | T011 V097–V105           |
| 424  | `await expect(shell).toHaveAttribute("data-portal-appearance", "dark")`  | T011 V097–V105           |
| 427  | `await expect(page).toHaveURL(/\/login$/)`                               | T011 V097–V105           |
| 428  | `await expect(shell).not.toHaveAttribute("data-portal-appearance")`      | T011 V097–V105           |
| 436  | `await expect(page).toHaveURL(/\/dashboard$/)`                           | T011 V097–V105           |
| 437  | `await expect(shell).toHaveAttribute("data-portal-appearance", "light")` | T011 V097–V105           |
| 439  | `await expect(shell).toHaveAttribute("data-portal-appearance", "light")` | T011 V097–V105           |
| 443  | `test(`                                                                  | T011 V097–V105           |
| 455  | `await page.setViewportSize({ width: 1440, height: 900 })`               | T011 V097–V105           |
| 461  | `await expect(page.getByRole("menu")).toHaveCSS(`                        | T011 V097–V105           |
| 465  | `await expect(`                                                          | T011 V097–V105           |
| 471  | `await expect(menu).toBeFocused()`                                       | T011 V097–V105           |
| 479  | `await expect(dialog).toHaveCSS("background-color", surface)`            | T011 V097–V105           |
| 482  | `await expect(input).toBeFocused()`                                      | T011 V097–V105           |
| 483  | `await expect(input).toHaveCSS(`                                         | T011 V097–V105           |
| 487  | `await page.screenshot({`                                                | T011 V097–V105           |
| 490  | `await page.setViewportSize({ width: 390, height: 844 })`                | T011 V097–V105           |
| 497  | `await page.screenshot({`                                                | T011 V097–V105           |
| 501  | `await expect(dialog).toBeHidden()`                                      | T011 V097–V105           |
| 505  | `await expect(toggle).toBeChecked()`                                     | T011 V097–V105           |
| 507  | `await expect(toggle).not.toBeChecked()`                                 | T011 V097–V105           |

## S4 source expression index

| Line | Original expression start                                                                   | Case / iteration buckets |
| ---- | ------------------------------------------------------------------------------------------- | ------------------------ |
| 68   | `await page.setViewportSize({ width: 1440, height: 1000 })`                                 | T012 V106–V107           |
| 167  | `await expect(`                                                                             | T012 V106–V107           |
| 172  | `test("Settings recovers from a failed initial read", async ({ page }) => {`                | T012 V106–V107           |
| 179  | `await expect(alert).toContainText("Settings are temporarily unavailable")`                 | T012 V106–V107           |
| 183  | `await expect(main.getByRole("alert")).toHaveCount(0)`                                      | T012 V106–V107           |
| 184  | `await expect(page.getByText("Current session", { exact: true })).toBeVisible()`            | T012 V106–V107           |
| 185  | `expect(state.settingsReads).toBeGreaterThanOrEqual(3)`                                     | T012 V106–V107           |
| 188  | `test("failed preference saves retain the draft and can be retried", async ({`              | T012 V106–V107           |
| 206  | `await expect(page.getByRole("main").getByRole("alert")).toContainText(`                    | T012 V106–V107           |
| 209  | `await expect(workflowUpdates).not.toBeChecked()`                                           | T012 V106–V107           |
| 210  | `expect(state.settings.preferences.workflowNotifications).toBe(true)`                       | T012 V106–V107           |
| 211  | `await expect(page.getByText("Settings saved", { exact: true })).toHaveCount(0)`            | T012 V106–V107           |
| 217  | `await expect(workflowUpdates).not.toBeChecked()`                                           | T012 V106–V107           |
| 218  | `await expect(save).toBeDisabled()`                                                         | T012 V106–V107           |
| 219  | `expect(state.preferenceWrites).toBe(2)`                                                    | T012 V106–V107           |
| 220  | `expect(state.lastPreferences?.workflowNotifications).toBe(false)`                          | T012 V106–V107           |
| 223  | `test("failed session revocation does not remove the session and can be retried", async ({` | T013 V108–V109           |
| 237  | `await expect(dialog.getByRole("alert")).toContainText(`                                    | T013 V108–V109           |
| 243  | `await expect(otherSession).toBeVisible()`                                                  | T013 V108–V109           |
| 244  | `expect(state.settings.sessions).toHaveLength(2)`                                           | T013 V108–V109           |
| 247  | `await expect(dialog).toHaveCount(0)`                                                       | T013 V108–V109           |
| 248  | `await expect(otherSession).toHaveCount(0)`                                                 | T013 V108–V109           |
| 249  | `expect(state.sessionDeletes).toBe(2)`                                                      | T013 V108–V109           |
| 250  | `expect(state.settings.sessions).toHaveLength(1)`                                           | T013 V108–V109           |
| 253  | `test("password change errors preserve inputs and success keeps logout optional", async ({` | T013 V108–V109           |
| 279  | `await expect(dialog.getByRole("alert")).toContainText(`                                    | T013 V108–V109           |
| 282  | `await expect(current).toHaveValue("current-password-value")`                               | T013 V108–V109           |
| 283  | `await expect(next).toHaveValue("New-password-value1")`                                     | T013 V108–V109           |
| 284  | `await expect(confirmation).toHaveValue("New-password-value1")`                             | T013 V108–V109           |
| 285  | `await expect(`                                                                             | T013 V108–V109           |
| 290  | `await expect(next).toHaveAttribute("type", "text")`                                        | T013 V108–V109           |
| 292  | `await expect(next).toHaveAttribute("type", "password")`                                    | T013 V108–V109           |
| 297  | `expect(Object.keys(state.passwordPayload ?? {}).sort()).toEqual([`                         | T013 V108–V109           |
| 301  | `await expect(`                                                                             | T013 V108–V109           |
| 305  | `await expect(page.getByRole("dialog")).toHaveCount(0)`                                     | T013 V108–V109           |
| 306  | `expect(state.revokeAllCalls).toBe(0)`                                                      | T013 V108–V109           |
| 307  | `expect(`                                                                                   | T013 V108–V109           |
| 312  | `test("Settings stays usable without horizontal overflow at supported widths", async ({`    | T025 V147–V150           |
| 324  | `await page.setViewportSize({ width, height })`                                             | T025 V147–V150           |
| 325  | `await expect(`                                                                             | T025 V147–V150           |
| 328  | `expect(`                                                                                   | T025 V147–V150           |
| 335  | `await page.screenshot({`                                                                   | T025 V147–V150           |
| 342  | `await expect(`                                                                             | T025 V147–V150           |
| 346  | `await expect(page.getByRole("dialog")).toHaveCount(0)`                                     | T025 V147–V150           |

## S5 source expression index

| Line | Original expression start                                                                                | Case / iteration buckets |
| ---- | -------------------------------------------------------------------------------------------------------- | ------------------------ |
| 93   | `await expect(`                                                                                          | T014 V110–V112           |
| 115  | `await expect(`                                                                                          | T014 V110–V112           |
| 119  | `test("password logout choice preserves both browsers until confirmed", async ({`                        | T014 V110–V112           |
| 131  | `expect(state.active.size).toBe(2)`                                                                      | T014 V110–V112           |
| 132  | `expect(state.revokeAllCalls).toBe(0)`                                                                   | T014 V110–V112           |
| 133  | `await expect(pageA).toHaveURL(/\/settings/)`                                                            | T014 V110–V112           |
| 136  | `await expect(`                                                                                          | T014 V110–V112           |
| 139  | `expect(`                                                                                                | T014 V110–V112           |
| 149  | `await expect(confirm).toContainText("including this one")`                                              | T014 V110–V112           |
| 151  | `expect(state.revokeAllCalls).toBe(0)`                                                                   | T014 V110–V112           |
| 152  | `expect(state.active.size).toBe(2)`                                                                      | T014 V110–V112           |
| 157  | `await expect(pageA).toHaveURL(/\/login/)`                                                               | T014 V110–V112           |
| 158  | `expect(state.revokeAllCalls).toBe(1)`                                                                   | T014 V110–V112           |
| 159  | `expect(`                                                                                                | T014 V110–V112           |
| 164  | `await expect(pageB).toHaveURL(/\/login/, { timeout: 10000 })`                                           | T014 V110–V112           |
| 165  | `expect(`                                                                                                | T014 V110–V112           |
| 172  | `test("individual session revocation redirects the other browser and transient checks do not", async ({` | T014 V110–V112           |
| 186  | `await expect.poll(() => state.meCallsB).toBeGreaterThan(before)`                                        | T014 V110–V112           |
| 187  | `await expect(pageB).toHaveURL(/\/settings/)`                                                            | T014 V110–V112           |
| 188  | `expect(`                                                                                                | T014 V110–V112           |
| 199  | `await expect.poll(() => state.active.has("b")).toBe(false)`                                             | T014 V110–V112           |
| 202  | `await expect(pageB).toHaveURL(/\/login/, { timeout: 10000 })`                                           | T014 V110–V112           |
| 203  | `expect(`                                                                                                | T014 V110–V112           |
| 206  | `await expect(pageA).toHaveURL(/\/settings/)`                                                            | T014 V110–V112           |
| 207  | `expect(state.active.has("a")).toBe(true)`                                                               | T014 V110–V112           |
