# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload.pg063.spec.ts >> PG-063 T023 operational workload through genuine rewrite
- Location: e2e-integrated\staff-workload.pg063.spec.ts:26:1

# Error details

```
Error: expect(received).toContainEqual(expected) // deep equality

Expected value: {"actor": "pg063-head", "correlation": "afa7f138-6b64-4279-a95c-ed800ea7f40b", "method": "GET", "path": "/api/workload", "receipt": "161fd325-b7c5-4f39-b04c-707275767553", "status": 200}
Received array: [{"actor": "pg063-head", "correlation": "d93dbe35-5bd9-401b-98ee-1b8fae29087f", "method": "GET", "path": "/", "receipt": "6458dceb-a9f6-4644-85bb-a5ddfa583d34", "status": 200}, {"actor": "pg063-head", "correlation": "afa7f138-6b64-4279-a95c-ed800ea7f40b", "method": "GET", "path": "/", "receipt": "161fd325-b7c5-4f39-b04c-707275767553", "status": 200}, {"actor": "pg063-head", "correlation": "6f6b70a7-dd7b-4fa2-af94-6f16d999577c", "method": "PUT", "path": "/capacity", "receipt": "fd6d1244-6b09-4744-a4a1-6d84aeaed3c5", "status": 200}, {"actor": "pg063-head", "correlation": "e479110f-19c4-4667-b4da-5065df359d3d", "method": "GET", "path": "/", "receipt": "b3d9ba85-7e60-4dc8-a327-d572641ec900", "status": 200}, {"actor": "pg063-head", "correlation": "e6d2df65-2a16-4a80-847e-cbb51acf43f2", "method": "GET", "path": "/", "receipt": "464d3cf1-b32d-4ae8-bdd7-d97260d65e78", "status": 200}, {"actor": "pg063-head", "correlation": "9a3b0627-a9fe-445e-92b4-bc59d8923c6d", "method": "GET", "path": "/", "receipt": "f7548656-8768-43d8-b3f3-edc7b51bed23", "status": 200}, {"actor": "pg063-staff", "correlation": "b75416f7-06ce-41c4-91cd-c6f2dac5d6ce", "method": "PUT", "path": "/api/workload/capacity", "receipt": "24469359-b31f-421e-ad76-3b4f5806ad78", "status": 403}, {"actor": "pg063-foreign", "correlation": "eea3fa5c-a9f0-4767-89c1-3d77e7206444", "method": "PUT", "path": "/api/workload/capacity", "receipt": "3af73087-e6c4-4807-85c7-4371277f9c6f", "status": 404}]
```

# Page snapshot

```yaml
- generic [active] [ref=f1e1]:
  - generic [ref=f1e3]:
    - complementary "Primary navigation" [ref=f1e4]:
      - generic [ref=f1e5]:
        - generic "Converyn" [ref=f1e7]:
          - img "Converyn" [ref=f1e8]
          - button "Collapse sidebar" [expanded] [ref=f1e9] [cursor=pointer]
        - navigation "Main menu" [ref=f1e12]:
          - paragraph [ref=f1e13]: STAFF ACCESS
          - link "Switch Workspace" [ref=f1e14] [cursor=pointer]:
            - /url: /module
          - paragraph [ref=f1e21]: Project Management
          - link "Staff Workload" [ref=f1e22] [cursor=pointer]:
            - /url: /staff-workload
          - generic [ref=f1e28]:
            - button "Project Workspace" [ref=f1e29] [cursor=pointer]
            - generic [ref=f1e35]:
              - link "Project Workspace overview" [ref=f1e36] [cursor=pointer]:
                - /url: /project-workspace/overview
                - generic [ref=f1e37]: Overview
              - link "Project Workspace Management" [ref=f1e38] [cursor=pointer]:
                - /url: /project-workspace
                - generic [ref=f1e39]: Management
          - link "Project Messages" [ref=f1e40] [cursor=pointer]:
            - /url: /messages?scope=project
          - paragraph [ref=f1e45]: Shared
          - link "Calendar" [ref=f1e47] [cursor=pointer]:
            - /url: /calendar
          - link "Internal Messages" [ref=f1e51] [cursor=pointer]:
            - /url: /messages?mode=internal
    - generic [ref=f1e57]:
      - banner [ref=f1e58]:
        - navigation "Breadcrumb" [ref=f1e59]:
          - list [ref=f1e60]:
            - listitem [ref=f1e61]:
              - link "Home" [ref=f1e62] [cursor=pointer]:
                - /url: /module
            - listitem [ref=f1e67]:
              - generic [ref=f1e70]: Staff Workload
        - generic [ref=f1e71]:
          - button "Switch to dark mode" [ref=f1e72] [cursor=pointer]
          - button "Notifications" [ref=f1e75] [cursor=pointer]
          - button "Account menu" [ref=f1e79] [cursor=pointer]:
            - generic [aria-hidden] [ref=f1e80]: PG
            - generic [ref=f1e81]:
              - generic [ref=f1e82]: pg063-head
              - generic [ref=f1e83]: PG063 Planning
      - main [ref=f1e86]:
        - generic [ref=f1e87]:
          - generic [ref=f1e88]:
            - heading "Staff Workload" [level=1] [ref=f1e90]
            - paragraph [ref=f1e91]: Monitor capacity, assignments, and availability for PG063 Planning.
          - button "Change workload week, starting November 9, 2026" [ref=f1e94] [cursor=pointer]
        - region "Staff workload overview" [ref=f1e98]:
          - article [ref=f1e99]:
            - generic [ref=f1e100]:
              - heading "Total Staff" [level=2] [ref=f1e108]
              - generic [ref=f1e109]:
                - paragraph [ref=f1e110]: "1"
                - paragraph [ref=f1e111]: Staff in your department
          - article [ref=f1e112]:
            - generic [ref=f1e113]:
              - heading "Available" [level=2] [ref=f1e120]
              - generic [ref=f1e121]:
                - paragraph [ref=f1e122]: "1"
                - paragraph [ref=f1e123]: 100% of active staff
          - article [ref=f1e124]:
            - generic [ref=f1e125]:
              - heading "Avg. Utilization" [level=2] [ref=f1e129]
              - generic [ref=f1e130]:
                - paragraph [ref=f1e131]: 0%
                - progressbar "Assigned hours against capacity" [ref=f1e132]
                - paragraph [ref=f1e133]: 0h assigned / 32h capacity
          - article [ref=f1e134]:
            - generic [ref=f1e135]:
              - heading "Overloaded" [level=2] [ref=f1e140]
              - generic [ref=f1e141]:
                - paragraph [ref=f1e142]: "0"
                - paragraph [ref=f1e143]: Within recorded capacity
        - paragraph [ref=f1e144]: Availability reflects weekly capacity estimates, not confirmed free time slots. View workload details for daily HR policy requirements and known scheduling conflicts.
        - region "Staff workload directory" [ref=f1e145]:
          - generic [ref=f1e146]:
            - generic [ref=f1e147]:
              - generic [ref=f1e151]: Search staff
              - searchbox "Search staff" [ref=f1e152]
            - combobox "Filter by team" [ref=f1e154]:
              - generic: All Teams
            - combobox "Filter by availability" [ref=f1e158]:
              - generic: All Availability
            - button "Assign staff 0" [ref=f1e161] [cursor=pointer]:
              - text: Assign staff
              - generic [ref=f1e162]: "0"
          - region "Staff workload table" [ref=f1e163]:
            - table [ref=f1e164]:
              - rowgroup [ref=f1e172]:
                - row [ref=f1e173]:
                  - columnheader "Staff" [ref=f1e174]
                  - columnheader "Skills" [ref=f1e175]
                  - columnheader "Assigned / Capacity" [ref=f1e176]
                  - columnheader "Utilization" [ref=f1e177]
                  - columnheader "Availability" [ref=f1e178]
                  - columnheader "Actions" [ref=f1e179]
              - rowgroup [ref=f1e180]:
                - row [ref=f1e181]:
                  - cell "Synthetic Alice No position" [ref=f1e182]:
                    - text: Synthetic Alice
                    - generic [ref=f1e183]: No position
                  - cell "—" [ref=f1e184]
                  - cell "0 / 32 hrs" [ref=f1e185]
                  - cell [ref=f1e186]:
                    - text: 0%
                    - progressbar "Synthetic Alice utilization" [ref=f1e188]
                  - cell "Available Time slots unconfirmed" [ref=f1e189]:
                    - generic [ref=f1e190]: Available
                    - generic [ref=f1e191]: Time slots unconfirmed
                  - cell [ref=f1e192]:
                    - button "More actions for Synthetic Alice" [ref=f1e194] [cursor=pointer]
          - generic [ref=f1e199]:
            - status [ref=f1e200]: Showing 1–1 of 1
            - navigation "Staff workload pages" [ref=f1e201]:
              - button "Previous page" [disabled] [ref=f1e202]: Prev
              - button "Page 1" [ref=f1e205] [cursor=pointer]: "1"
              - button "Next page" [disabled] [ref=f1e206]: Next
  - button "Open Next.js Dev Tools" [ref=f1e214] [cursor=pointer]
  - alert [ref=f1e218]
```

# Test source

```ts
  75  |     observed.push({
  76  |       receipt: headers["x-pg063-receipt"],
  77  |       correlation: headers["x-correlation-id"],
  78  |       method: response.request().method(),
  79  |       path: new URL(response.url()).pathname,
  80  |       status: response.status(),
  81  |       actor,
  82  |     })
  83  |   }
  84  |   const table = page.getByRole("region", { name: "Staff workload table" })
  85  |   async function read(remount: boolean) {
  86  |     const pending = wait("GET", "/api/workload").then(async (response) => ({
  87  |       response,
  88  |       payload: await response.json(),
  89  |     }))
  90  |     if (remount) await page.reload()
  91  |     else await page.goto(`${origin}/staff-workload`)
  92  |     const { response, payload } = await pending
  93  |     expect(new URL(response.url()).searchParams.get("week")).toBe(week)
  94  |     expect(response.status()).toBe(200)
  95  |     expect(payload.staff.map((row: { id: string }) => row.id)).toEqual([
  96  |       employeeId,
  97  |     ])
  98  |     expect(payload.staff[0].capacity).toEqual(
  99  |       remount
  100 |         ? expect.objectContaining({ scheduledHours: 40, timeOffHours: 8 })
  101 |         : null,
  102 |     )
  103 |     receive(response, head.id)
  104 |     await expect(
  105 |       table.getByText("Synthetic Alice", { exact: true }),
  106 |     ).toBeVisible()
  107 |   }
  108 |   await read(false)
  109 |   await table
  110 |     .getByRole("button", { name: "More actions for Synthetic Alice" })
  111 |     .click()
  112 |   await page
  113 |     .getByRole("menuitem", { name: "Edit capacity", exact: true })
  114 |     .click()
  115 |   const dialog = page.getByRole("dialog", { name: "Edit weekly capacity" })
  116 |   await dialog.getByLabel("Scheduled hours", { exact: true }).fill("40")
  117 |   await dialog.getByLabel("Time off / holiday hours", { exact: true }).fill("8")
  118 |   const saving = wait("PUT", "/api/workload/capacity")
  119 |   const refreshed = wait("GET", "/api/workload").then((response) =>
  120 |     response.finished(),
  121 |   )
  122 |   await dialog
  123 |     .getByRole("button", { name: "Save capacity", exact: true })
  124 |     .click()
  125 |   const saved = await saving
  126 |   expect(saved.status()).toBe(200)
  127 |   expect(await saved.json()).toEqual({ saved: true })
  128 |   receive(saved, head.id)
  129 |   await expect(dialog).toHaveCount(0)
  130 |   await refreshed
  131 |   await read(true)
  132 |   await expect(table).toContainText("0 / 32 hrs")
  133 |   const denialReceipts: Receipt[] = []
  134 |   for (const [actor, status] of [
  135 |     [ordinary, 403],
  136 |     [foreign, 404],
  137 |   ] as const) {
  138 |     const response = await request.put(`${upstream}/api/workload/capacity`, {
  139 |       headers: { Authorization: `Bearer ${actor.token}` },
  140 |       data: { employeeId, week, scheduledHours: 100, timeOffHours: 0 },
  141 |     })
  142 |     expect(response.status()).toBe(status)
  143 |     const headers = response.headers()
  144 |     denialReceipts.push({
  145 |       receipt: headers["x-pg063-receipt"],
  146 |       correlation: headers["x-correlation-id"],
  147 |       method: "PUT",
  148 |       path: "/api/workload/capacity",
  149 |       status,
  150 |       actor: actor.id,
  151 |     })
  152 |   }
  153 |   const after = await inspect<State>("state")
  154 |   mkdirSync(output, { recursive: true })
  155 |   writeFileSync(
  156 |     resolve(output, "pg063-rewrite-receipts.json"),
  157 |     JSON.stringify(
  158 |       {
  159 |         attempt: process.env.PG063_REWRITE_ATTEMPT,
  160 |         revision: process.env.PG063_SOURCE_REVISION,
  161 |         case: "T023",
  162 |         variants: ["V169", "V170"],
  163 |         employeeId,
  164 |         week,
  165 |         browser: observed,
  166 |         directDenials: denialReceipts,
  167 |         independent: after,
  168 |       },
  169 |       null,
  170 |       2,
  171 |     ),
  172 |     { flag: "wx" },
  173 |   )
  174 |   for (const receipt of [...observed, ...denialReceipts])
> 175 |     expect(after.receipts).toContainEqual(receipt)
      |                            ^ Error: expect(received).toContainEqual(expected) // deep equality
  176 |   expect(after.capacities).toEqual([
  177 |     {
  178 |       employeeId,
  179 |       week,
  180 |       scheduledHours: 40,
  181 |       timeOffHours: 8,
  182 |       updatedById: head.id,
  183 |     },
  184 |   ])
  185 |   expect(after.audit).toEqual([
  186 |     {
  187 |       event: "CAPACITY_UPDATED",
  188 |       actorId: head.id,
  189 |       subjectId: employeeId,
  190 |       changes: [
  191 |         { field: "Week", before: null, after: week },
  192 |         { field: "Scheduled hours", before: null, after: 40 },
  193 |         { field: "Time off hours", before: null, after: 8 },
  194 |       ],
  195 |     },
  196 |   ])
  197 |   expect(after.changedTables).toEqual([
  198 |     "ServiceOperationLog",
  199 |     "WorkloadCapacity",
  200 |   ])
  201 |   expect(after.tableCount).toBe(baseline.tableCount)
  202 | })
  203 | 
```