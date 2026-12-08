# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: messages\internal-conversations.spec.ts >> Internal Messages shares the same thread across Admin modules at 1440px
- Location: e2e\messages\internal-conversations.spec.ts:205:3

# Error details

```
Error: Unexpected internal chat request: GET /api/internal-conversations/chat-1/events
```

```
Error: locator.fill: Test ended.
Call log:
  - waiting for getByRole('textbox', { name: 'Message Dani Colleague', exact: true })

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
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
                            - textbox "Message Dani Colleague" [ref=e71]:
                                - /placeholder: Write a message…
                            - button "Send message" [disabled]
                        - generic [ref=e72]: 0/4000
        - button "Open Monrick AI" [ref=e73]
    - alert [ref=e76]: Messages
```

# Test source

```ts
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
  187 |     ).toBeVisible()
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
> 247 |           .fill("Shared across workspaces")
      |            ^ Error: locator.fill: Test ended.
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
  347 |       await send.click()
```
