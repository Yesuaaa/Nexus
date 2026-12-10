import { options as mixedOptions, setup as mixedSetup } from "./mixed.js"
import renderWorkspace, {
  browserFixtureName,
  options as browserOptions,
} from "./workspace-browser.js"

export { inbox, submissions, teardown, workspaces } from "./mixed.js"

export const options = {
  scenarios: {
    ...mixedOptions.scenarios,
    workspace_page: {
      ...browserOptions.scenarios.workspace_page,
      exec: "workspacePage",
      maxDuration: "20s",
      gracefulStop: "0s",
    },
  },
  thresholds: {
    ...mixedOptions.thresholds,
    "iterations{scenario:workspace_page}": ["count==3"],
    "checks{scenario:workspace_page}": ["rate==1"],
  },
  summaryTrendStats: ["min", "med", "p(95)", "max"],
}

export function setup() {
  const workspaceName = browserFixtureName()
  return { ...mixedSetup(), workspaceName }
}

export function workspacePage({ staff, workspaceName }) {
  return renderWorkspace({ token: staff.token, workspaceName })
}
