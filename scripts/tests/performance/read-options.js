const workload = {
  executor: "constant-arrival-rate",
  rate: 5,
  timeUnit: "1s",
  preAllocatedVUs: 30,
  gracefulStop: "6s",
}

export const readOptions = {
  scenarios: {
    warmup: { ...workload, duration: "1m" },
    baseline: { ...workload, startTime: "1m6s", duration: "2m" },
  },
  summaryTrendStats: ["avg", "med", "p(95)", "p(99)", "max"],
  thresholds: {
    "http_req_duration{scenario:baseline}": ["p(95)<500"],
    "http_req_failed{scenario:baseline}": ["rate<0.01"],
    "checks{scenario:baseline}": ["rate>0.99"],
    "dropped_iterations{scenario:baseline}": ["count==0"],
  },
}
