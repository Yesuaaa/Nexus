# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: messages\internal-conversations.spec.ts >> internal conversation search filters colleagues and retains the open thread at 390px
- Location: e2e\messages\internal-conversations.spec.ts:143:3

# Error details

```
Error: Unexpected internal chat request: GET /api/internal-conversations/chat-1/events
```

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('region', { name: 'Internal conversation', exact: true })
Expected: visible
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('region', { name: 'Internal conversation', exact: true }) with timeout 5000ms
  - waiting for getByRole('region', { name: 'Internal conversation', exact: true })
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
- main "Messages":
    - status: Loading conversation…
- alert
```

# Test source

```ts
  87  |       request.method() === "GET"
  88  |     )
  89  |       return route.fulfill({ json: history() })
  90  |     if (path === "/api/internal-conversations/chat-1/read") {
  91  |       expect(request.method()).toBe("PATCH")
  92  |       state.reads++
  93  |       state.unread = 0
  94  |       return route.fulfill({
  95  |         json: { ok: true, unreadCount: 0, conversationUnreadCount: 0 },
  96  |       })
  97  |     }
  98  |     if (path === "/api/internal-conversations/chat-1/messages") {
  99  |       expect(request.method()).toBe("POST")
  100 |       const body = request.postDataJSON() as {
  101 |         body: string
  102 |         clientMessageId: string
  103 |       }
  104 |       expect(Object.keys(body).sort()).toEqual(["body", "clientMessageId"])
  105 |       state.sends.push(body)
  106 |       let message = state.messages.find(
  107 |         (item) => item.clientMessageId === body.clientMessageId,
  108 |       )
  109 |       if (!message) {
  110 |         message = {
  111 |           id: `message-${state.messages.length + 1}`,
  112 |           ...body,
  113 |           sender: { id: "sender-1", fullName: "Sender" },
  114 |           createdAt: new Date().toISOString(),
  115 |           editedAt: null,
  116 |           deletedAt: null,
  117 |           purgeAt: null,
  118 |         }
  119 |         state.messages.push(message)
  120 |       }
  121 |       if (state.failAfterSave) {
  122 |         state.failAfterSave = false
  123 |         return route.fulfill({
  124 |           status: 503,
  125 |           json: { error: "Connection interrupted. Retry your message." },
  126 |         })
  127 |       }
  128 |       return route.fulfill({ status: 201, json: { message } })
  129 |     }
  130 |     throw new Error(
  131 |       `Unexpected internal chat request: ${request.method()} ${path}`,
  132 |     )
  133 |   })
  134 |   await page.route("**/api/request-conversations", (route) =>
  135 |     route.fulfill({
  136 |       json: { conversations: [], nextCursor: null, unreadCount: 0 },
  137 |     }),
  138 |   )
  139 |   return state
  140 | }
  141 |
  142 | for (const width of [1440, 390]) {
  143 |   test(`internal conversation search filters colleagues and retains the open thread at ${width}px`, async ({
  144 |     page,
  145 |   }) => {
  146 |     await page.setViewportSize({ width, height: 900 })
  147 |     const state = await internalChat(page, "STAFF")
  148 |     state.created = true
  149 |     state.unread = 3
  150 |     await page.goto("/messages?mode=internal")
  151 |     const rail = page.getByRole("navigation", {
  152 |       name: "Conversations",
  153 |       exact: true,
  154 |     })
  155 |     const search = rail.getByRole("searchbox", {
  156 |       name: "Search conversations",
  157 |       exact: true,
  158 |     })
  159 |     if (width >= 768) {
  160 |       await rail
  161 |         .getByRole("button", { name: "Collapse conversations", exact: true })
  162 |         .click()
  163 |       await rail
  164 |         .getByRole("button", { name: "Search conversations", exact: true })
  165 |         .click()
  166 |       await expect(search).toBeFocused()
  167 |     }
  168 |     await search.fill("  DANI   designer  ")
  169 |     const colleague = rail.getByRole("link", { name: /^Dani Colleague/ })
  170 |     await expect(colleague).toBeVisible()
  171 |     await expect(colleague).toHaveAttribute(
  172 |       "aria-label",
  173 |       "Dani Colleague, 3 unread messages",
  174 |     )
  175 |     await search.fill("no-such-colleague")
  176 |     await expect(
  177 |       rail.getByText("No conversations found.", { exact: true }),
  178 |     ).toBeVisible()
  179 |     await expect(colleague).toHaveCount(0)
  180 |     expect(state.reads).toBe(0)
  181 |     await rail
  182 |       .getByRole("button", { name: "Clear conversation search", exact: true })
  183 |       .click()
  184 |     await colleague.click()
  185 |     await expect(
  186 |       page.getByRole("region", { name: "Internal conversation", exact: true }),
> 187 |     ).toBeVisible()
      |       ^ Error: expect(locator).toBeVisible() failed
  188 |     if (width < 768)
  189 |       await page
  190 |         .getByRole("link", { name: "All internal conversations", exact: true })
  191 |         .click()
  192 |     await search.fill("no-such-colleague")
  193 |     if (width >= 768)
  194 |       await expect(
  195 |         page.getByRole("region", {
  196 |           name: "Internal conversation",
  197 |           exact: true,
  198 |         }),
  199 |       ).toBeVisible()
  200 |     expect(state.creates).toHaveLength(0)
  201 |   })
  202 | }
  203 |
  204 | for (const width of [1440, 390]) {
  205 |   test(`Internal Messages shares the same thread across Admin modules at ${width}px`, async ({
  206 |     page,
  207 |   }) => {
  208 |     await page.setViewportSize({ width, height: 900 })
  209 |     const state = await internalChat(page, "ADMIN")
  210 |     for (const moduleName of ["Service Operations", "People & HR"]) {
  211 |       await page.goto("/module")
  212 |       // Keyboard focus brings the requested card into the visible carousel slot.
  213 |       await page
  214 |         .getByRole("link", {
  215 |           name: `Open ${moduleName} workspace`,
  216 |           exact: true,
  217 |         })
  218 |         .focus()
  219 |       await page
  220 |         .getByRole("link", {
  221 |           name: `Open ${moduleName} workspace`,
  222 |           exact: true,
  223 |         })
  224 |         .click()
  225 |       if (width < 768)
  226 |         await page.getByRole("button", { name: "Open navigation menu" }).click()
  227 |       const menu = page.getByRole("navigation", {
  228 |         name: "Main menu",
  229 |         exact: true,
  230 |       })
  231 |       await expect(menu.getByText("Shared", { exact: true })).toBeVisible()
  232 |       await menu
  233 |         .getByRole("link", { name: "Internal Messages", exact: true })
  234 |         .click()
  235 |       await expect(page).toHaveURL(/\/messages\?mode=internal$/)
  236 |       await expect(page.locator("#app-sidebar")).toHaveCount(0)
  237 |       const rail = page.getByRole("navigation", {
  238 |         name: "Conversations",
  239 |         exact: true,
  240 |       })
  241 |       if (!state.created) {
  242 |         await page
  243 |           .getByRole("button", { name: "Dani Colleague Designer", exact: true })
  244 |           .click()
  245 |         await page
  246 |           .getByRole("textbox", { name: "Message Dani Colleague", exact: true })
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
```
