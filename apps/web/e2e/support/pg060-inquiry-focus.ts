import { expect, type Page } from "@playwright/test"

export async function verifyPg060InquiryFocus(page: Page) {
  const lanes = [
    {
      variant: "V113",
      width: 390,
      inputs: { firstName: "" },
      unchecked: [] as string[],
      errors: { firstName: "Enter your first name." },
    },
    {
      variant: "V114",
      width: 767,
      inputs: { email: "not-an-email", subject: "ab" },
      unchecked: [] as string[],
      errors: {
        email: "Enter a valid email address.",
        subject: "Enter a subject (3–160 characters).",
      },
    },
    {
      variant: "V115",
      width: 768,
      inputs: {},
      unchecked: ["termsAccepted", "agreed"],
      errors: {
        termsAccepted: "Agree to the terms before sending your inquiry.",
        agreed: "Acknowledge that an inquiry does not confirm a booking.",
      },
    },
    {
      variant: "V116",
      width: 1440,
      inputs: {},
      unchecked: ["agreed"],
      errors: {
        agreed: "Acknowledge that an inquiry does not confirm a booking.",
      },
    },
  ]
  const baseline = {
    firstName: "Alex",
    lastName: "Rivera",
    email: "alex.rivera@example.test",
    contactNumber: "+639123456789",
    subject: "Website redesign",
    message: "Please review the website redesign.",
  }
  const failures: unknown[] = []
  for (const lane of lanes) {
    const attempt = await page.context().newPage()
    try {
      let posts = 0
      let submitEnabled = false
      await attempt.route(
        "**/api/public/services/*/inquiries",
        async (route) => {
          if (route.request().method() === "POST") posts += 1
          if (!submitEnabled) {
            await route.abort("blockedbyclient")
            return
          }
          expect(new URL(route.request().url()).pathname).toBe(
            "/api/public/services/service-1/inquiries",
          )
          await route.fulfill(
            posts === 1
              ? {
                  status: 409,
                  json: {
                    error:
                      "Refresh the page and review the current Terms of Use before submitting.",
                  },
                }
              : {
                  status: 201,
                  json: {
                    inquiry: { id: `pg060-${lane.variant}`, status: "PENDING" },
                  },
                },
          )
        },
      )
      await attempt.setViewportSize({ width: lane.width, height: 844 })
      await attempt.goto("/explore/services/test-service/inquire")
      await expect(
        attempt.getByRole("link", {
          name: "Back to Test Service service",
          exact: true,
        }),
      ).toHaveAttribute("href", "/explore/services/test-service")
      const form = attempt.locator("form").filter({
        has: attempt.getByRole("button", { name: "Send inquiry", exact: true }),
      })
      async function tabTo(locator: ReturnType<Page["locator"]>) {
        for (let tabs = 0; tabs < 32; tabs += 1) {
          if (await locator.evaluate((node) => node === document.activeElement))
            break
          await attempt.keyboard.press("Tab")
        }
        await expect(locator, lane.variant).toBeFocused()
      }
      await expect(form).toHaveAttribute("novalidate", "")
      for (const [field, value] of Object.entries({
        ...baseline,
        ...lane.inputs,
      })) {
        await form.locator(`#inquiry-${field}`).fill(value)
      }
      for (const id of ["termsAccepted", "agreed"]) {
        const checkbox = form.locator(`#inquiry-${id}`)
        const checked = !lane.unchecked.includes(id)
        await tabTo(checkbox)
        await attempt.keyboard.press("Space")
        await expect(checkbox).toHaveJSProperty("checked", true)
        if (!checked) await attempt.keyboard.press("Space")
        await expect(checkbox).toHaveJSProperty("checked", checked)
      }
      const send = form.getByRole("button", {
        name: "Send inquiry",
        exact: true,
      })
      await tabTo(send)
      await attempt.keyboard.press("Enter")
      const errors = Object.entries(lane.errors)
      for (const [field, message] of errors) {
        if (message === undefined) continue
        await expect(
          form.locator(`#inquiry-error-${field}`),
          lane.variant,
        ).toHaveText(message)
        const input = form.locator(`#inquiry-${field}`)
        await expect(input, lane.variant).toHaveAttribute(
          "aria-invalid",
          "true",
        )
        await expect(input, lane.variant).toHaveAttribute(
          "aria-describedby",
          `inquiry-error-${field}`,
        )
      }
      await expect(
        form.locator(`#inquiry-${errors[0][0]}`),
        lane.variant,
      ).toBeFocused()
      expect(posts, lane.variant).toBe(0)
      console.log(
        `PG-060 T021/A077.05/${lane.variant}: focused inquiry-${errors[0][0]}, zero POSTs`,
      )
      for (const field of Object.keys(
        lane.inputs,
      ) as (keyof typeof baseline)[]) {
        await form.locator(`#inquiry-${field}`).fill(baseline[field])
      }
      for (const field of lane.unchecked) {
        await tabTo(form.locator(`#inquiry-${field}`))
        await attempt.keyboard.press("Space")
      }
      for (const [field, feedback] of [
        ["termsAccepted", "Agree to the terms before sending your inquiry."],
        ["agreed", "Acknowledge that an inquiry does not confirm a booking."],
      ]) {
        const consent = form.locator(`#inquiry-${field}`)
        await expect(consent).toBeChecked()
        await tabTo(consent)
        await attempt.keyboard.press("Space")
        await tabTo(send)
        await attempt.keyboard.press("Enter")
        await expect(form.locator(`#inquiry-error-${field}`)).toHaveText(
          feedback,
        )
        await expect(consent).toBeFocused()
        expect(posts).toBe(0)
        await attempt.keyboard.press("Space")
        await expect(consent).toBeChecked()
      }
      submitEnabled = true
      await tabTo(send)
      await attempt.keyboard.press("Enter")
      await expect(form.getByRole("alert")).toContainText(
        "Refresh the page and review the current Terms of Use before submitting.",
      )
      await expect(send).toBeEnabled()
      await expect(form.locator("#inquiry-subject")).toHaveValue(
        baseline.subject,
      )
      await tabTo(send)
      await attempt.keyboard.press("Enter")
      await expect(
        attempt.getByText(`INQ-pg060-${lane.variant}`, { exact: true }),
      ).toBeVisible()
      expect(posts).toBe(2)
      console.log(
        `PG-060 T021/A077–A078,A120/${lane.variant}: keyboard consent, exact binding, 409 recovery, 201 receipt`,
      )
    } catch (error) {
      failures.push(
        new Error(`PG-060 T021/A077.05/${lane.variant}`, { cause: error }),
      )
    } finally {
      await attempt.close()
    }
  }
  if (failures.length > 0)
    throw new AggregateError(failures, "PG-060 inquiry focus")
}
