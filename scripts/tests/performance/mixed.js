import workspaceRead, { verifyWorkspaceFixture } from "./project-workspaces.js"
import inboxRead, { verifyInboxFixture } from "./request-inbox.js"
import requestSubmission, { fixtureServiceId } from "./request-submission.js"
import { signIn, signOut } from "./session.js"

const defaultDurationSeconds = 20
const graceSeconds = 6
const workflows = [
  {
    exec: "workspaces",
    rate: 5,
    intervalSeconds: 1,
    latencyMs: 500,
    checkRate: "rate>0.99",
  },
  {
    exec: "inbox",
    rate: 3,
    intervalSeconds: 1,
    latencyMs: 500,
    checkRate: "rate>0.99",
  },
  {
    exec: "submissions",
    rate: 1,
    intervalSeconds: 2,
    latencyMs: 1000,
    checkRate: "rate==1",
  },
]

export function mixedOptions(steps) {
  const scenarios = {}
  const thresholds = {}
  let startSeconds = 0
  for (const step of steps) {
    const durationSeconds = step.durationSeconds ?? defaultDurationSeconds
    for (const workflow of workflows) {
      const name = step.name ? `${step.name}_${workflow.exec}` : workflow.exec
      const rate = workflow.rate * step.multiplier
      const requestsPerSecond = rate / workflow.intervalSeconds
      scenarios[name] = {
        executor: "constant-arrival-rate",
        exec: workflow.exec,
        startTime: `${startSeconds}s`,
        duration: `${durationSeconds}s`,
        gracefulStop: `${graceSeconds}s`,
        rate,
        timeUnit: `${workflow.intervalSeconds}s`,
        preAllocatedVUs: Math.ceil(requestsPerSecond * graceSeconds),
      }
      const tag = `{scenario:${name}}`
      thresholds[`http_req_duration${tag}`] = [`p(95)<${workflow.latencyMs}`]
      thresholds[`checks${tag}`] = [workflow.checkRate]
      thresholds[`iterations${tag}`] = [
        `count>=${durationSeconds * requestsPerSecond - 1}`,
      ]
      thresholds[`dropped_iterations${tag}`] = ["count==0"]
    }
    startSeconds += durationSeconds + graceSeconds
  }
  return { scenarios, thresholds }
}

export const options = mixedOptions([{ multiplier: 1 }])

export function setup() {
  const serviceId = fixtureServiceId()
  const staff = signIn("STAFF")
  try {
    verifyWorkspaceFixture(staff.token)
    verifyInboxFixture(staff.token)
    return { staff, client: signIn("USER", "BENCHMARK_CLIENT"), serviceId }
  } catch (error) {
    signOut(staff)
    throw error
  }
}

export function workspaces({ staff }) {
  workspaceRead(staff)
}

export function inbox({ staff }) {
  inboxRead(staff)
}

export function submissions({ client, serviceId }) {
  requestSubmission({ token: client.token, serviceId })
}

export function teardown({ staff, client }) {
  try {
    signOut(staff)
  } finally {
    signOut(client)
  }
}
