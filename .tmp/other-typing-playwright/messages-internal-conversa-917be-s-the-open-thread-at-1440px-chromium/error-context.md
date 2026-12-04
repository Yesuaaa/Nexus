# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: messages\internal-conversations.spec.ts >> internal conversation search filters colleagues and retains the open thread at 1440px
- Location: e2e\messages\internal-conversations.spec.ts:143:3

# Error details

```
Error: Unexpected internal chat request: GET /api/internal-conversations/chat-1/events
```

# Page snapshot

```yaml
- generic [ref=e1]:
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
                - button "Collapse conversations" [expanded] [ref=e35] [cursor=pointer]
            - generic [ref=e40]:
                - generic [ref=e41]:
                    - generic [ref=e45]: Search conversations
                    - searchbox "Search conversations" [active] [ref=e46]: no-such-colleague
                - button "Clear conversation search" [ref=e47] [cursor=pointer]
            - generic [ref=e51]:
                - status [ref=e52]: No conversations found.
                - paragraph [ref=e54]: Internal chats
                - paragraph [ref=e56]: Start a chat
        - main "Messages" [ref=e57]:
            - region "Internal conversation" [ref=e61]:
                - generic [ref=e62]:
                    - generic [aria-hidden] [ref=e63]: DC
                    - generic [ref=e64]:
                        - heading "Dani Colleague" [level=2] [ref=e65]
                        - paragraph [ref=e66]: Designer
                - log "Internal conversation messages" [ref=e67]:
                    - paragraph [ref=e68]: No messages yet. Start the conversation below.
                - form "Send a message" [ref=e69]:
                    - generic [ref=e70]: Message Dani Colleague
                    - generic [ref=e72]:
                        - textbox "Message Dani Colleague" [ref=e73]:
                            - /placeholder: Write a message…
                        - button "Send message" [disabled]
                    - generic [ref=e74]: 0/4000
    - alert [ref=e75]
```

# Test source

```ts
  30  |     failAfterSave: false,
  31  |     failCreate: false,
  32  |     creates: [] as string[],
  33  |     sends: [] as { body: string; clientMessageId: string }[],
  34  |     messages: [] as RequestMessage[],
  35  |     unread: 0,
  36  |     reads: 0,
  37  |   }
  38  |   const history = () => ({
  39  |     conversation: participant,
  40  |     canSend: state.canSend,
  41  |     messages: state.messages,
  42  |     nextCursor: null,
  43  |   })
  44  |   await page.route("**/api/internal-conversations**", async (route) => {
  45  |     const request = route.request()
  46  |     const path = new URL(request.url()).pathname
  47  |     expect(request.headers().authorization).toBe("Bearer test-session")
  48  |     if (path === "/api/internal-conversations/contacts") {
  49  |       expect(request.method()).toBe("GET")
  50  |       return route.fulfill({ json: [participant] })
  51  |     }
  52  |     if (path === "/api/internal-conversations" && request.method() === "GET")
  53  |       return route.fulfill({
  54  |         json: {
  55  |           conversations: state.created
  56  |             ? [
  57  |                 {
  58  |                   id: "chat-1",
  59  |                   participant,
  60  |                   updatedAt: "2026-11-02T08:00:00Z",
  61  |                   lastMessage: state.messages.at(-1) ?? null,
  62  |                   unreadCount: state.unread,
  63  |                 },
  64  |               ]
  65  |             : [],
  66  |           nextCursor: null,
  67  |           unreadCount: state.unread,
  68  |         },
  69  |       })
  70  |     if (path === "/api/internal-conversations" && request.method() === "POST") {
  71  |       const body = request.postDataJSON() as { recipientId: string }
  72  |       expect(body).toEqual({ recipientId: participant.id })
  73  |       state.creates.push(body.recipientId)
  74  |       if (state.failCreate)
  75  |         return route.fulfill({
  76  |           status: 503,
  77  |           json: { error: "Chat unavailable. Try again." },
  78  |         })
  79  |       state.created = true
  80  |       return route.fulfill({
  81  |         status: 201,
  82  |         json: { id: "chat-1", ...history() },
  83  |       })
  84  |     }
  85  |     if (
  86  |       path === "/api/internal-conversations/chat-1" &&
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
> 130 |     throw new Error(
      |           ^ Error: Unexpected internal chat request: GET /api/internal-conversations/chat-1/events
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
```
