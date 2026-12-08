# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: messages\internal-conversations.spec.ts >> reading an internal chat clears its topbar badge immediately
- Location: e2e\messages\internal-conversations.spec.ts:577:1

# Error details

```
Error: expect(locator).toHaveText(expected) failed

Locator: getByRole('banner').getByRole('link', { name: 'Messages, 3 unread', exact: true })
Expected: "3"
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toHaveText" getByRole('banner').getByRole('link', { name: 'Messages, 3 unread', exact: true }) with timeout 5000ms
  - waiting for getByRole('banner').getByRole('link', { name: 'Messages, 3 unread', exact: true })

```

```yaml
- banner:
    - navigation "Breadcrumb":
        - list:
            - listitem:
                - link "Home":
                    - /url: /module
            - listitem: Messages
    - button "Notifications"
    - button "Account menu": Test Person
- navigation "Conversations":
    - link "Back to workspace":
        - /url: /module
    - heading "Messages" [level=1]
    - button "Collapse conversations" [expanded]
    - text: Search conversations
    - searchbox "Search conversations"
    - paragraph: Internal chats
    - link "Dani Colleague, 3 unread messages":
        - /url: /messages?mode=internal&internal=chat-1
        - text: Dani Colleague 3 Designer
    - paragraph: Start a chat
- main "Messages":
    - heading "Select a conversation" [level=2]
    - paragraph: Choose a staff member or administrator to start a private chat.
- alert
```

# Test source

```ts
  497 | test("collapsed internal rail keeps chats and contacts within its width", async ({
  498 |   page,
  499 | }) => {
  500 |   await page.setViewportSize({ width: 1440, height: 900 })
  501 |   const state = await internalChat(page, "STAFF")
  502 |   state.created = true
  503 |   state.unread = 3
  504 |   await page.route("**/api/internal-conversations/contacts", (route) =>
  505 |     route.fulfill({
  506 |       json: [
  507 |         {
  508 |           id: "recipient-2",
  509 |           fullName: "Alex Department Colleague With A Long Name",
  510 |           email: "alex@example.com",
  511 |           role: "STAFF",
  512 |           position: "Senior Designer",
  513 |           isActive: true,
  514 |           accountDeletedAt: null,
  515 |           department: { id: "design", name: "Design" },
  516 |         },
  517 |         ...Array.from({ length: 20 }, (_, index) => ({
  518 |           id: `extra-contact-${index}`,
  519 |           fullName: `Department colleague ${index}`,
  520 |           email: `colleague${index}@example.com`,
  521 |           role: "STAFF",
  522 |           position: "Staff",
  523 |           isActive: true,
  524 |           accountDeletedAt: null,
  525 |           department: { id: "design", name: "Design" },
  526 |         })),
  527 |       ],
  528 |     }),
  529 |   )
  530 |   await page.goto("/messages?mode=internal")
  531 |   const nav = page.getByRole("navigation", {
  532 |     name: "Conversations",
  533 |     exact: true,
  534 |   })
  535 |   await nav
  536 |     .getByRole("button", { name: "Collapse conversations", exact: true })
  537 |     .click()
  538 |   const chat = nav.getByRole("link", {
  539 |     name: "Dani Colleague, 3 unread messages",
  540 |     exact: true,
  541 |   })
  542 |   const contact = nav.getByRole("button", {
  543 |     name: "Alex Department Colleague With A Long Name Senior Designer",
  544 |     exact: true,
  545 |   })
  546 |   await expect(chat).toBeVisible()
  547 |   await expect(contact).toBeVisible()
  548 |   await expect(nav.getByText("Internal chats", { exact: true })).toBeHidden()
  549 |   await expect(nav.getByText("Start a chat", { exact: true })).toBeHidden()
  550 |   await expect(nav.getByText("Senior Designer", { exact: true })).toBeHidden()
  551 |   const list = nav.locator("#conversation-list")
  552 |   await expect
  553 |     .poll(() =>
  554 |       list.evaluate((element) => element.scrollHeight > element.clientHeight),
  555 |     )
  556 |     .toBe(true)
  557 |   await expect
  558 |     .poll(() =>
  559 |       list.evaluate((element) => element.scrollWidth <= element.clientWidth),
  560 |     )
  561 |     .toBe(true)
  562 |   const railBox = await nav.boundingBox()
  563 |   for (const row of [chat, contact]) {
  564 |     const box = await row.boundingBox()
  565 |     expect(box!.x).toBeGreaterThanOrEqual(railBox!.x)
  566 |     expect(box!.x + box!.width).toBeLessThanOrEqual(railBox!.x + railBox!.width)
  567 |   }
  568 |   await page.screenshot({ path: "test-results/internal-rail-collapsed.png" })
  569 |   await nav
  570 |     .getByRole("button", { name: "Expand conversations", exact: true })
  571 |     .click()
  572 |   await expect(nav.getByText("Internal chats", { exact: true })).toBeVisible()
  573 |   await expect(nav.getByText("Start a chat", { exact: true })).toBeVisible()
  574 |   await expect(nav.getByText("Senior Designer", { exact: true })).toBeVisible()
  575 | })
  576 |
  577 | test("reading an internal chat clears its topbar badge immediately", async ({
  578 |   page,
  579 | }) => {
  580 |   const state = await internalChat(page, "STAFF")
  581 |   state.created = true
  582 |   state.unread = 3
  583 |   state.messages.push({
  584 |     id: "unread-reply",
  585 |     clientMessageId: "unread-reply",
  586 |     body: "Please review this update",
  587 |     sender: { id: "recipient-1", fullName: "Dani Colleague" },
  588 |     createdAt: new Date().toISOString(),
  589 |     editedAt: null,
  590 |     deletedAt: null,
  591 |     purgeAt: null,
  592 |   })
  593 |   await page.goto("/messages?mode=internal")
  594 |   const topbar = page.getByRole("banner")
  595 |   await expect(
  596 |     topbar.getByRole("link", { name: "Messages, 3 unread", exact: true }),
> 597 |   ).toHaveText("3")
      |     ^ Error: expect(locator).toHaveText(expected) failed
  598 |   await page
  599 |     .getByRole("navigation", { name: "Conversations", exact: true })
  600 |     .getByRole("link", {
  601 |       name: "Dani Colleague, 3 unread messages",
  602 |       exact: true,
  603 |     })
  604 |     .click()
  605 |   const link = topbar.getByRole("link", { name: "Messages", exact: true })
  606 |   await expect(link).toBeVisible()
  607 |   await expect(link.locator("span")).toHaveCount(0)
  608 |   expect(state.unread).toBe(0)
  609 | })
  610 |
```
