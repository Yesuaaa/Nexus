# Static tooling

Run `node scripts/qa/fixtures.mjs`. The runner accepts no repository or target input. It creates disposable, network-disabled containers with no host mounts, one CPU, 1 GiB, 128 PIDs, dropped capabilities and a 45-second CLI timeout. The driver prints digest-bound JSON success records and checks container absence. A failed control sets a nonzero exit while allowing independent tools to run.

Semgrep uses a local generic marker rule with metrics and version checks off. Gitleaks uses a synthetic literal rule and full redaction. Require exactly one match for each. Trivy must find qa-fixture in the CycloneDX components of an invented npm lock. Raw tool reports stay inside the worker or in memory. Direct dependency declarations and the lockfile hash are in integrity.json. The image inventory is in the pinned runner constants and tool table. No application, container vulnerability or secret assessment was performed. Broad assessment is BLOCKED.

For review, record the revision, digest, rule ID, sanitized location, disposition, reviewer and expiry. Reproduce disputed detections with a harmless minimal example. Require independent review before accepting a false positive and retest after a rule change. Never publish source fragments, credentials, full scanner output or broad suppressions.

## Control verification on 82cbcd6c

The marker rules now run with clean controls. Semgrep must report both files scanned and one positive on sample.txt. Gitleaks must return one expected rule and omit the literal marker from the entire JSON report. The output formatter permits only tool, digest, numeric exit and expected outcome. It discards raw stderr. This tests reporting for synthetic content. It makes no claim about production secrets or rule coverage.

## Offline advisory database

The pinned Aqua 0.77.0 image downloaded schema 2 from `ghcr.io/aquasecurity/trivy-db:2` at 2026-12-21 13:20:56 UTC. [Aqua's database guidance](https://trivy.dev/docs/latest/advanced/self-hosting/) describes this registry and offline layout. The local trivy.db was 1,969,504,256 bytes with SHA-256 `6d344b2fc8d7d76c7ef3bf17898cbe2de716dbedc51fe0137f2ec6ba58f22e31`. This is a local integrity pin after download from the official repository. No detached vendor signature was checked.

Updated 2026-12-21 11:02:03 UTC. The driver rejects this snapshot from **2026-12-22 11:02:03 UTC** at the recorded fractional second, or if timestamps, schema or digest differ. Run `node scripts/qa/offline.mjs trivy` with the local ignored cache. It mounts only the db directory read-only with network none, forces memory caching, disables updates and requires the synthetic package in the JSON inventory. This verifies database compatibility without examining any application dependency.

To refresh, use a new folder under .local-testing/qa-cache. The following PowerShell provisioning command needs registry access. Never attach the repository or a target during download.

```powershell
$name = 'trivy-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
$folder = New-Item -ItemType Directory -Path ".local-testing/qa-cache/$name" -ErrorAction Stop
$image = 'sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36'
docker --context desktop-linux run --rm --pull=never --cap-drop=ALL --security-opt=no-new-privileges --memory=2g --cpus=1 --pids-limit=96 --mount "type=bind,src=$($folder.FullName),dst=/cache" $image image --cache-dir /cache --db-repository ghcr.io/aquasecurity/trivy-db:2 --download-db-only --no-progress --timeout 4m
if ($LASTEXITCODE -ne 0) { throw 'Database download failed' }
Get-Content "$folder/db/metadata.json"
Get-FileHash "$folder/db/trivy.db"
```

After reviewing timestamps, schema and origin, record the folder name, exact metadata and lowercase SHA-256 in scripts/qa/advisory.json. Re-run the contract and offline checks before updating the evidence manifest. Keep prior evidence separate.
