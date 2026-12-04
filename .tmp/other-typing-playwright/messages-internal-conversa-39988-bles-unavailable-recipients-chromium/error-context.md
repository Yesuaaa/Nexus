# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: messages\internal-conversations.spec.ts >> internal chat polling receives replies, clears unread state and disables unavailable recipients
- Location: e2e\messages\internal-conversations.spec.ts:452:1

# Error details

```
Error: Unexpected internal chat request: GET /api/internal-conversations/chat-1/events
```

```
Error: expect(locator).toContainText(expected) failed

Locator: getByRole('region', { name: 'Internal conversation' }).getByRole('article')
Expected substring: "Incoming colleague reply"
Error: element(s) not found

Call log:
  - Expect "toContainText" getByRole('region', { name: 'Internal conversation' }).getByRole('article') with timeout 5000ms
  - waiting for getByRole('region', { name: 'Internal conversation' }).getByRole('article')
  - Test ended.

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
    - text: Search conversations
    - searchbox "Search conversations"
    - paragraph: Internal chats
    - link "Dani Colleague":
        - /url: /messages?mode=internal&internal=chat-1
        - text: Dani Colleague Designer
    - paragraph: Start a chat
- main "Messages":
    - region "Internal conversation":
        - heading "Dani Colleague" [level=2]
        - paragraph: Designer
        - log "Internal conversation messages":
            - paragraph: No messages yet. Start the conversation below.
        - form "Send a message":
            - text: Message Dani Colleague
            - textbox "Message Dani Colleague":
                - /placeholder: Write a message…
            - button "Send message" [disabled]
            - text: 0/4000
- button "Open Monrick AI"
- alert
```

# Test source

```ts
  373 |       else await page.goto("/messages?mode=internal")
  374 |       const navigation = page.getByRole("navigation", {
  375 |         name: "Conversations",
  376 |         exact: true,
  377 |       })
  378 |       await expect(
  379 |         navigation.getByRole("link", { name: "Dani Colleague", exact: true }),
  380 |       ).toHaveCount(1)
  381 |       await expect(
  382 |         navigation.getByRole("button", {
  383 |           name: "Dani Colleague Designer",
  384 |           exact: true,
  385 |         }),
  386 |       ).toHaveCount(0)
  387 |       expect(state.creates).toEqual(["recipient-1"])
  388 |       if (role === "STAFF" && width === 1440) {
  389 |         await navigation
  390 |           .getByRole("button", { name: "Collapse conversations", exact: true })
  391 |           .click()
  392 |         await expect(
  393 |           navigation.getByRole("button", {
  394 |             name: "Expand conversations",
  395 |             exact: true,
  396 |           }),
  397 |         ).toBeVisible()
  398 |       }
  399 |       const clientChats = navigation.getByRole("link", {
  400 |         name: "Back to client chats",
  401 |         exact: true,
  402 |       })
  403 |       await expect(clientChats).toHaveCount(0)
  404 |       await expect(
  405 |         navigation.getByRole("button", {
  406 |           name: "Open internal conversations",
  407 |           exact: true,
  408 |         }),
  409 |       ).toHaveCount(0)
  410 |       await expect(
  411 |         navigation.getByRole("link", { name: "Dani Colleague", exact: true }),
  412 |       ).toBeVisible()
  413 |       expect(
  414 |         await page.evaluate(
  415 |           () => document.documentElement.scrollWidth <= innerWidth,
  416 |         ),
  417 |       ).toBe(true)
  418 |     })
  419 |   }
  420 | }
  421 |
  422 | test("internal chat creation failure can be retried without navigating to an absent thread", async ({
  423 |   page,
  424 | }) => {
  425 |   const state = await internalChat(page, "STAFF")
  426 |   state.failCreate = true
  427 |   await page.goto("/messages?mode=internal")
  428 |   const contact = page.getByRole("button", {
  429 |     name: "Dani Colleague Designer",
  430 |     exact: true,
  431 |   })
  432 |   await contact.click()
  433 |   await expect(
  434 |     page.getByText("Chat unavailable. Try again.", { exact: true }),
  435 |   ).toBeVisible()
  436 |   await expect(
  437 |     page
  438 |       .getByRole("navigation", { name: "Conversations", exact: true })
  439 |       .getByRole("alert"),
  440 |   ).toHaveCount(0)
  441 |   await expect(page).toHaveURL(/\/messages\?mode=internal$/)
  442 |   expect(state.created).toBe(false)
  443 |   state.failCreate = false
  444 |   await page.reload()
  445 |   await page
  446 |     .getByRole("button", { name: "Dani Colleague Designer", exact: true })
  447 |     .click()
  448 |   await expect(page).toHaveURL(/internal=chat-1$/)
  449 |   expect(state.creates).toEqual(["recipient-1", "recipient-1"])
  450 | })
  451 |
  452 | test("internal chat polling receives replies, clears unread state and disables unavailable recipients", async ({
  453 |   page,
  454 | }) => {
  455 |   await page.clock.install()
  456 |   const state = await internalChat(page, "ADMIN")
  457 |   state.created = true
  458 |   await page.goto("/messages?mode=internal&internal=chat-1")
  459 |   const chat = page.getByRole("region", { name: "Internal conversation" })
  460 |   await expect(chat.getByRole("textbox")).toBeVisible()
  461 |   state.messages.push({
  462 |     id: "reply-1",
  463 |     clientMessageId: "reply-id",
  464 |     body: "Incoming colleague reply",
  465 |     sender: { id: "recipient-1", fullName: "Dani Colleague" },
  466 |     createdAt: new Date().toISOString(),
  467 |     editedAt: null,
  468 |     deletedAt: null,
  469 |     purgeAt: null,
  470 |   })
  471 |   state.unread = 1
  472 |   await page.clock.fastForward(15_000)
> 473 |   await expect(chat.getByRole("article")).toContainText(
      |                                           ^ Error: expect(locator).toContainText(expected) failed
  474 |     "Incoming colleague reply",
  475 |   )
  476 |   await expect.poll(() => state.reads).toBe(1)
  477 |   expect(state.unread).toBe(0)
  478 |   await expect(
  479 |     page
  480 |       .getByRole("navigation", { name: "Conversations", exact: true })
  481 |       .getByRole("link", { name: "Dani Colleague", exact: true }),
  482 |   ).toBeVisible()
  483 |   state.canSend = false
  484 |   await page.clock.fastForward(15_000)
  485 |   await expect(
  486 |     chat.getByText("Messaging is unavailable for this account.", {
  487 |       exact: true,
  488 |     }),
  489 |   ).toBeVisible()
  490 |   await expect(chat.getByRole("textbox")).toHaveCount(0)
  491 |   await expect(chat.getByRole("article")).toContainText(
  492 |     "Incoming colleague reply",
  493 |   )
  494 |   expect(state.sends).toEqual([])
  495 | })
  496 |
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
```
