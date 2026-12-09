# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: messages\internal-conversations.spec.ts >> clients cannot open internal conversation presentation or controls
- Location: e2e\messages\internal-conversations.spec.ts:289:1

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  - 1
+ Received  + 3

- Array []
+ Array [
+   "Unhandled API request: GET /api/inquiry-conversations/unread",
+ ]
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
    - generic [ref=e4]:
        - banner [ref=e5]:
            - navigation "Breadcrumb" [ref=e6]:
                - list [ref=e7]:
                    - listitem [ref=e8]:
                        - link "Home" [ref=e9] [cursor=pointer]:
                            - /url: /dashboard
                    - listitem [ref=e14]:
                        - generic [ref=e17]: Messages
            - generic [ref=e18]:
                - button "Notifications" [ref=e19] [cursor=pointer]
                - button "Account menu" [ref=e23] [cursor=pointer]:
                    - generic [aria-hidden] [ref=e24]: TP
                    - generic [ref=e25]: Test Person
        - navigation "Conversations" [ref=e29]:
            - generic [ref=e30]:
                - link "Back to dashboard" [ref=e31] [cursor=pointer]:
                    - /url: /dashboard
                - heading "Messages" [level=1] [ref=e34]
                - button "Collapse conversations" [expanded] [ref=e35] [cursor=pointer]
            - link "Inquiry Chat" [ref=e38] [cursor=pointer]:
                - /url: /messages?mode=inquiry
            - generic [ref=e43]:
                - generic [ref=e45]:
                    - generic [ref=e49]: Search conversations
                    - searchbox "Search conversations" [ref=e50]
                - button "Archived conversations" [ref=e51] [cursor=pointer]
            - generic [ref=e56]:
                - heading "No conversations yet" [level=2] [ref=e59]
                - paragraph [ref=e60]: Conversations appear here when a service request is accepted or an assigned project starts.
        - main "Messages" [ref=e61]:
            - generic [ref=e62]:
                - heading "Select a conversation" [level=2] [ref=e65]
                - paragraph [ref=e66]: Choose a conversation to discuss your bookings or projects.
    - alert [ref=e67]
```

# Test source

```ts
  1   | import { expect, test, type Page } from "@playwright/test"
  2   | import type { Account } from "../src/features/auth/model/types"
  3   | import {
  4   |   canAccessPayroll,
  5   |   Permissions,
  6   | } from "../src/features/auth/model/permissions"
  7   | import type { Department } from "../src/features/departments/api/departments-api"
  8   | import type { Employee } from "../src/features/employees/api/employees-api"
  9   | import type { ServiceListing } from "../src/features/public-services/model/types"
  10  | import type {
  11  |   PricingTemplate,
  12  |   PricingConfigurationInput,
  13  |   Service,
  14  |   ServiceInput,
  15  | } from "../src/features/services/api/services-api"
  16  | import { defaultPreferences } from "../src/features/settings/api/settings-api"
  17  | import { moduleRegistry } from "../src/features/workspaces/model/module-registry"
  18  |
  19  | const pageErrors = new WeakMap<Page, string[]>()
  20  | export const live = process.env.NEXUS_E2E_LIVE === "1"
  21  |
  22  | export const testAccounts = {
  23  |   SUPERADMIN: {
  24  |     email: "testsuperadmin@nexus.com",
  25  |     passwordKey: "NEXUS_E2E_SUPERADMIN_PASSWORD",
  26  |   },
  27  |   ADMIN: {
  28  |     email: "testadmin@nexus.com",
  29  |     passwordKey: "NEXUS_E2E_ADMIN_PASSWORD",
  30  |   },
  31  |   STAFF: {
  32  |     email: "teststaff@nexus.com",
  33  |     passwordKey: "NEXUS_E2E_STAFF_PASSWORD",
  34  |   },
  35  |   USER: {
  36  |     email: "testuser@nexus.com",
  37  |     passwordKey: "NEXUS_E2E_USER_PASSWORD",
  38  |   },
  39  |   DEACTIVATED: {
  40  |     email: "deactivated@nexus.com",
  41  |     passwordKey: "NEXUS_E2E_DEACTIVATED_PASSWORD",
  42  |   },
  43  | } as const
  44  |
  45  | export function configureRegressionTest() {
  46  |   test.use({ reducedMotion: "reduce" })
  47  |   // Keep real credentials and bearer tokens out of browser artifacts.
  48  |   if (live) test.use({ trace: "off", screenshot: "off", video: "off" })
  49  |
  50  |   test.beforeEach(({ page }) => {
  51  |     const errors: string[] = []
  52  |     pageErrors.set(page, errors)
  53  |     page.on("pageerror", (error) => errors.push(error.message))
  54  |     page.on("console", (message) => {
  55  |       if (
  56  |         message.type() === "error" &&
  57  |         /hydration|hydrated/i.test(message.text())
  58  |       ) {
  59  |         errors.push(message.text())
  60  |       }
  61  |     })
  62  |   })
  63  |
  64  |   test.afterEach(({ page }) => {
> 65  |     expect(pageErrors.get(page)).toEqual([])
      |                                  ^ Error: expect(received).toEqual(expected) // deep equality
  66  |   })
  67  | }
  68  |
  69  | export function accountFor(
  70  |   role: Account["role"],
  71  |   overrides?: Partial<Account>,
  72  | ): Account {
  73  |   const permissions: Account["permissions"] = [
  74  |     Permissions.DASHBOARD_READ,
  75  |     Permissions.PROFILE_READ,
  76  |     Permissions.PROFILE_CHANGE_PASSWORD,
  77  |   ]
  78  |   if (role !== "USER") permissions.push(Permissions.DEPARTMENTS_READ)
  79  |   if (role === "ADMIN" || role === "SUPERADMIN") {
  80  |     permissions.push(
  81  |       Permissions.DEPARTMENTS_MANAGE,
  82  |       Permissions.DEPARTMENTS_DELETE,
  83  |     )
  84  |   }
  85  |   if (role === "ADMIN" || role === "SUPERADMIN") {
  86  |     permissions.push(
  87  |       Permissions.CLIENTS_READ,
  88  |       Permissions.CLIENTS_CREATE,
  89  |       Permissions.EMPLOYEES_READ,
  90  |       Permissions.EMPLOYEES_MANAGE,
  91  |       Permissions.SERVICES_READ,
  92  |       Permissions.SERVICES_MANAGE,
  93  |     )
  94  |   }
  95  |   if (role === "ADMIN")
  96  |     permissions.push(Permissions.PAYROLL_READ, Permissions.PAYROLL_MANAGE)
  97  |   if (role === "SUPERADMIN") permissions.push(Permissions.PAYROLL_READ)
  98  |   if (role === "SUPERADMIN") {
  99  |     permissions.push(
  100 |       Permissions.MODULES_ACCESS_ALL,
  101 |       Permissions.ORGANIZATION_READ_ALL,
  102 |       Permissions.ADMINISTRATION_MANAGE_ALL,
  103 |       Permissions.BUSINESS_CONVERSATIONS_INSPECT,
  104 |       Permissions.ACCOUNTS_READ,
  105 |       Permissions.ACCOUNTS_RESET_PASSWORD,
  106 |       Permissions.ACCOUNTS_CREATE_BASIC,
  107 |       Permissions.ACCOUNTS_CREATE_PRIVILEGED,
  108 |       Permissions.ACCOUNTS_ASSIGN_BASIC,
  109 |       Permissions.ACCOUNTS_ASSIGN_PRIVILEGED,
  110 |       Permissions.ACCOUNTS_STATUS_BASIC,
  111 |       Permissions.ACCOUNTS_STATUS_PRIVILEGED,
  112 |     )
  113 |   }
  114 |   return {
  115 |     id: "actor",
  116 |     email: testAccounts[role].email,
  117 |     fullName: "Test Person",
  118 |     contactNumber: null,
  119 |     role,
  120 |     isActive: true,
  121 |     permissions,
  122 |     createdAt: "2026-01-01T00:00:00.000Z",
  123 |     ...overrides,
  124 |   }
  125 | }
  126 |
  127 | export type MockApiOptions = {
  128 |   accessToken?: () => string
  129 |   pricingTemplates?: PricingTemplate[]
  130 |   account?: Partial<Account>
  131 |   initialServices?: Service[]
  132 |   initialUsers?: Account[]
  133 |   initialDepartments?: Department[]
  134 |   initialEmployees?: Employee[]
  135 | }
  136 |
  137 | export async function mockApi(
  138 |   page: Page,
  139 |   role: Account["role"],
  140 |   options?: MockApiOptions,
  141 | ) {
  142 |   const currentUser = accountFor(role, options?.account)
  143 |   const pricingTemplates = [...(options?.pricingTemplates ?? [])]
  144 |   function pricingFields(body: ServiceInput) {
  145 |     const timestamp = "2026-01-02T00:00:00.000Z"
  146 |     const template = body.pricingTemplate
  147 |       ? {
  148 |           ...body.pricingTemplate,
  149 |           id: `pricing-${pricingTemplates.length + 1}`,
  150 |           amount: body.pricingTemplate.amount?.toFixed(2) ?? null,
  151 |           createdAt: timestamp,
  152 |           updatedAt: timestamp,
  153 |         }
  154 |       : (pricingTemplates.find((item) => item.id === body.pricingTemplateId) ??
  155 |         null)
  156 |     if (body.pricingTemplate && template) pricingTemplates.push(template)
  157 |     return {
  158 |       pricingTemplateId: template?.id ?? null,
  159 |       pricingTemplate: template,
  160 |       packages: body.packages.map((item, index) => ({
  161 |         ...item,
  162 |         id: item.id ?? `package-${index + 1}`,
  163 |         amount: item.amount?.toFixed(2) ?? null,
  164 |         createdAt: timestamp,
  165 |         updatedAt: timestamp,
```
