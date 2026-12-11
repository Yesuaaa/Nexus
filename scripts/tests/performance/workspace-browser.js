/* global __ENV */
import { check } from "k6"
import { browser } from "k6/browser"
import { Trend } from "k6/metrics"
import { origin } from "./http.js"
import { signIn, signOut } from "./session.js"

const workspaceVisible = new Trend("workspace_visible_ms", true)

export const options = {
  scenarios: {
    workspace_page: {
      executor: "shared-iterations",
      vus: 1,
      iterations: 3,
      maxDuration: "3m",
      options: { browser: { type: "chromium" } },
    },
  },
  thresholds: {
    checks: ["rate==1"],
    iterations: ["count==3"],
  },
  summaryTrendStats: ["min", "med", "max"],
}

export function setup() {
  const workspaceName = browserFixtureName()
  return { ...signIn("STAFF"), workspaceName }
}

export function browserFixtureName() {
  const workspaceName = __ENV.BENCHMARK_WORKSPACE_NAME?.trim()
  if (!workspaceName) {
    throw new Error("Set BENCHMARK_WORKSPACE_NAME to a visible workspace name.")
  }
  return workspaceName
}

export const teardown = signOut

export default async function ({ token, workspaceName }) {
  const context = await browser.newContext()
  let visible = false
  try {
    await context.addInitScript(`
      if (window === window.top && window.location.origin === ${JSON.stringify(origin)}) {
        sessionStorage.setItem("nexus.auth.token", ${JSON.stringify(token)})
      }
    `)
    const page = await context.newPage()
    const started = Date.now()
    const response = await page.goto(`${origin}/project-workspace`, {
      waitUntil: "domcontentloaded",
    })
    if (
      !check(response, {
        "workspace page responded with HTTP 200": (res) =>
          res?.status() === 200,
      })
    ) {
      return
    }
    await page.getByText(workspaceName, { exact: true }).first().waitFor({
      state: "visible",
    })
    visible = true
    workspaceVisible.add(Date.now() - started)
  } finally {
    check(visible, { "seeded workspace rendered": (rendered) => rendered })
    await context.close()
  }
}
