# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: messages\internal-conversations.spec.ts >> ADMIN starts an internal chat and retries a saved message at 1440px
- Location: e2e\messages\internal-conversations.spec.ts:321:5

# Error details

```
Error: Unexpected internal chat request: GET /api/internal-conversations/chat-1/events
```

```
Error: locator.click: Test ended.
Call log:
  - waiting for getByRole('region', { name: 'Internal conversation' }).getByRole('button', { name: 'Send message', exact: true })
    - locator resolved to <button type="submit" data-slot="button" aria-label="Send message" class="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 bg-[#203f8c] text-white hover:bg-[#172f70] disabled:hover:bg-[#203f8c] text-sm size-9 shrink-0 rounded-full p-0">…</button>
  - attempting click action
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed

```

# Page snapshot

```yaml
- generic [ref=e1]:
    - generic [ref=e2]:
        - generic [ref=e4]:
            - banner [ref=e5]:
                - navigation "Breadcrumb" [ref=e6]:
                    - list [ref=e7]:
                        - listitem [ref=e8]:
                            - link "Home" [ref=e9] [cursor=pointer]:
                                - /url: /module
                        - listitem [ref=e14]:
                            - generic [ref=e17]: Messages
                - generic [ref=e18]:
                    - button "Notifications" [ref=e19] [cursor=pointer]
                    - button "Account menu" [ref=e23] [cursor=pointer]:
                        - generic [aria-hidden] [ref=e24]: TP
                        - generic [ref=e25]: Test Person
            - navigation "Conversations" [ref=e29]:
                - generic [ref=e30]:
                    - link "Back to workspace" [ref=e31] [cursor=pointer]:
                        - /url: /module
                    - heading "Messages" [level=1] [ref=e34]
                - generic [ref=e38]:
                    - generic [ref=e42]: Search conversations
                    - searchbox "Search conversations" [ref=e43]
                - generic [ref=e44]:
                    - generic [ref=e45]:
                        - paragraph [ref=e46]: Internal chats
                        - link "Dani Colleague" [ref=e47] [cursor=pointer]:
                            - /url: /messages?mode=internal&internal=chat-1
                            - generic [aria-hidden] [ref=e48]: DC
                            - generic [ref=e49]:
                                - generic [ref=e50]: Dani Colleague
                                - generic [ref=e52]: Designer
                    - paragraph [ref=e54]: Start a chat
            - main "Messages" [ref=e55]:
                - region "Internal conversation" [ref=e59]:
                    - generic [ref=e60]:
                        - generic [aria-hidden] [ref=e61]: DC
                        - generic [ref=e62]:
                            - heading "Dani Colleague" [level=2] [ref=e63]
                            - paragraph [ref=e64]: Designer
                    - log "Internal conversation messages" [ref=e65]:
                        - paragraph [ref=e66]: No messages yet. Start the conversation below.
                    - form "Send a message" [ref=e67]:
                        - generic [ref=e68]: Message Dani Colleague
                        - generic [ref=e70]:
                            - textbox "Message Dani Colleague" [active] [ref=e71]:
                                - /placeholder: Write a message…
                                - text: Hello Dani <script>alert('plain text')</script>
                            - button "Send message" [ref=e72]
                        - generic [ref=e76]: 47/4000
        - button "Open Monrick AI" [ref=e77]
    - alert [ref=e80]: Messages
```

# Test source

```ts
  247 |           .fill("Shared across workspaces")
  248 |         await page
  249 |           .getByRole("button", { name: "Send message", exact: true })
  250 |           .click()
  251 |       } else {
  252 |         await rail
  253 |           .getByRole("link", { name: "Dani Colleague", exact: true })
  254 |           .click()
  255 |       }
  256 |       await expect(page).toHaveURL(/\/messages\?mode=internal&internal=chat-1$/)
  257 |       await expect(
  258 |         page
  259 |           .getByRole("region", { name: "Internal conversation" })
  260 |           .getByRole("article"),
  261 |       ).toContainText("Shared across workspaces")
  262 |     }
  263 |     expect(state.creates).toEqual(["recipient-1"])
  264 |     expect(state.sends).toHaveLength(1)
  265 |     expect(state.messages).toHaveLength(1)
  266 |   })
  267 | }
  268 |
  269 | for (const role of ["STAFF", "SUPERADMIN"] as const) {
  270 |   test(`${role} can open shared Internal Messages from its module`, async ({
  271 |     page,
  272 |   }) => {
  273 |     await internalChat(page, role)
  274 |     await page.goto(role === "STAFF" ? "/project-workspace" : "/accounts")
  275 |     await page
  276 |       .getByRole("navigation", { name: "Main menu", exact: true })
  277 |       .getByRole("link", { name: "Internal Messages", exact: true })
  278 |       .click()
  279 |     await expect(page).toHaveURL(/\/messages\?mode=internal$/)
  280 |     await expect(
  281 |       page.getByRole("button", {
  282 |         name: "Dani Colleague Designer",
  283 |         exact: true,
  284 |       }),
  285 |     ).toBeVisible()
  286 |   })
  287 | }
  288 |
  289 | test("clients cannot open internal conversation presentation or controls", async ({
  290 |   page,
  291 | }) => {
  292 |   await restoreSession(page, "USER")
  293 |   const internalRequests: string[] = []
  294 |   page.on("request", (request) => {
  295 |     if (
  296 |       new URL(request.url()).pathname.startsWith("/api/internal-conversations")
  297 |     )
  298 |       internalRequests.push(request.url())
  299 |   })
  300 |   await page.goto("/messages?mode=internal&internal=chat-1")
  301 |   await expect(
  302 |     page.getByRole("heading", { name: "Messages", exact: true }),
  303 |   ).toBeVisible()
  304 |   await expect(
  305 |     page.getByRole("region", { name: "Internal conversation" }),
  306 |   ).toHaveCount(0)
  307 |   await expect(
  308 |     page.getByRole("link", { name: "Internal Messages", exact: true }),
  309 |   ).toHaveCount(0)
  310 |   await expect(
  311 |     page.getByRole("button", {
  312 |       name: "Open internal conversations",
  313 |       exact: true,
  314 |     }),
  315 |   ).toHaveCount(0)
  316 |   expect(internalRequests).toEqual([])
  317 | })
  318 |
  319 | for (const role of ["STAFF", "ADMIN", "SUPERADMIN"] as const) {
  320 |   for (const width of [1440, 390]) {
  321 |     test(`${role} starts an internal chat and retries a saved message at ${width}px`, async ({
  322 |       page,
  323 |     }) => {
  324 |       await page.setViewportSize({ width, height: 900 })
  325 |       const state = await internalChat(page, role)
  326 |       await page.goto("/messages?mode=internal")
  327 |       await page
  328 |         .getByRole("button", { name: "Dani Colleague Designer", exact: true })
  329 |         .click()
  330 |       await expect(page).toHaveURL(/\/messages\?mode=internal&internal=chat-1$/)
  331 |       const chat = page.getByRole("region", { name: "Internal conversation" })
  332 |       const input = chat.getByRole("textbox", {
  333 |         name: "Message Dani Colleague",
  334 |         exact: true,
  335 |       })
  336 |       const send = chat.getByRole("button", {
  337 |         name: "Send message",
  338 |         exact: true,
  339 |       })
  340 |       await expect(send).toBeDisabled()
  341 |       await input.fill("   ")
  342 |       await expect(send).toBeDisabled()
  343 |       await expect(input).toHaveAttribute("maxlength", "4000")
  344 |       const body = "Hello Dani\n<script>alert('plain text')</script>"
  345 |       await input.fill(body)
  346 |       state.failAfterSave = true
> 347 |       await send.click()
      |                  ^ Error: locator.click: Test ended.
  348 |       await expect(
  349 |         page.getByText("Connection interrupted. Retry your message.", {
  350 |           exact: true,
  351 |         }),
  352 |       ).toBeVisible()
  353 |       await expect(chat.getByRole("alert")).toHaveCount(0)
  354 |       await expect(input).toHaveValue(body)
  355 |       await send.click()
  356 |       await expect(input).toHaveValue("")
  357 |       await expect(chat.getByRole("article")).toHaveCount(1)
  358 |       await expect(chat.getByRole("article")).toContainText(body)
  359 |       await expect(chat.getByRole("article").locator("script")).toHaveCount(0)
  360 |       expect(state.sends).toHaveLength(2)
  361 |       expect(state.sends[1]).toEqual(state.sends[0])
  362 |       expect(state.sends[0].clientMessageId).toMatch(/^[0-9a-f-]{36}$/)
  363 |       expect(state.messages).toHaveLength(1)
  364 |       await page.reload()
  365 |       await expect(chat.getByRole("article")).toHaveCount(1)
  366 |       if (width === 390)
  367 |         await chat
  368 |           .getByRole("link", {
  369 |             name: "All internal conversations",
  370 |             exact: true,
  371 |           })
  372 |           .click()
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
```
