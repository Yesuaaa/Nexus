# Monitoring and dashboards

The monitor function provisions Prometheus and Grafana inside the observer's network namespace after the workload. Loopback ports 9170, 9090 and 3000 are private. The exporter serves only numeric measurements. A random temporary Grafana administrator credential is supplied at launch. No persistent dashboard or host access remains.

The Synthetic workload dashboard is generated from measured series. The observer creates a Prometheus datasource, saves and reloads the dashboard and queries every panel through the Grafana proxy. A missing series fails verification. Prometheus scrapes every second. Evidence is the sanitized panel output and run ID. The check covers provisioning and data access, without visual inspection.

Interpret each series as a batch snapshot. p95_ms, requests, errors and rps describe the concurrent health phase. available summarizes successful health checks. queries and query_ms are qa_app deltas including browser traffic. connections includes the sampling session. memory_bytes and cpu_seconds_total are cgroup measurements by container. cpu_percent averages consumption over the workload window including admission overhead. Peak memory, continuous uptime, server-side route histograms, background queue times and per-query attribution need separate instrumentation. Do not infer them from repeated scrapes.
