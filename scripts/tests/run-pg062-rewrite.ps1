param(
  [Parameter(Mandatory=$true)][string]$ApiMirror,
  [Parameter(Mandatory=$true)][string]$WebMirror,
  [Parameter(Mandatory=$true)][string]$Evidence
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$apiRoot = (Resolve-Path -LiteralPath $ApiMirror).Path
$webRoot = (Resolve-Path -LiteralPath $WebMirror).Path
$evidencePath = (Resolve-Path -LiteralPath $Evidence).Path
if ((Split-Path -Parent $apiRoot) -ne $repo -or (Split-Path -Leaf $apiRoot) -notmatch '^\.pg062-[a-f0-9]{32}$' -or
    (Split-Path -Parent $webRoot) -ne $repo -or (Split-Path -Leaf $webRoot) -notmatch '^\.pg062-browser-[a-f0-9]{32}$') {
  throw 'PG-062 rewrite requires verified task-owned source mirrors'
}
$api = Join-Path $apiRoot 'apps/api'
$web = Join-Path $webRoot 'apps/web'
if (@(Get-ChildItem -LiteralPath $api,$web -Force -Filter '.env*').Count) {
  throw 'Unexpected dotenv in rewrite mirrors'
}
if (@(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object LocalPort -In 51931,51932).Count) {
  throw 'A rewrite port is already owned'
}
foreach ($key in @(Get-ChildItem Env: | Where-Object {
  $_.Name -match 'DATABASE|DIRECT_URL|SHADOW|SUPABASE|XENDIT|SMTP|RESEND|SENDGRID|OPENAI|ANTHROPIC|^AWS_|^NEXUS_E2E|^NEXT_PUBLIC_API_URL$|^NODE_OPTIONS|^NODE_TLS_REJECT_UNAUTHORIZED$|^PLAYWRIGHT_CHANNEL|^CI$'
} | ForEach-Object Name)) {
  Remove-Item -LiteralPath "Env:$key"
}
foreach ($key in @('DATABASE_URL','DIRECT_URL','SHADOW_DATABASE_URL')) {
  Set-Item "Env:$key" 'pg062-owned-embedded'
}
foreach ($key in @('PAYROLL_LOCAL_SIMULATOR','PAYROLL_XENDIT_TEST_ENABLED','WORKFLOW_LOCAL_PAYMENT_SIMULATOR','WORKFLOW_XENDIT_TEST_ENABLED','WORKFLOW_XENDIT_LIVE_ENABLED')) {
  Set-Item "Env:$key" 'false'
}
$env:SESSION_GEOLOCATION = 'disabled'
$env:API_PROXY_TARGET = 'http://127.0.0.1:51932'
$env:NEXUS_E2E_BASE_URL = 'http://127.0.0.1:51931'
$env:NEXUS_NEXT_DIST_DIR = '.next-pg062-rewrite'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:PG062_REWRITE_KEY = [guid]::NewGuid().ToString('N')
$env:PG062_REWRITE_ATTEMPT = "pg062-rewrite-$([guid]::NewGuid().ToString('N'))"
$env:PG062_SOURCE_REVISION = git -C "$repo" rev-parse HEAD
if ($LASTEXITCODE) { throw 'Cannot associate source revision' }
$node = (Get-Command node.exe).Source
$backend = $null
$next = $null
$exitCode = 1
$backendVerified = $false

function Wait-OwnedListener($process, [int]$port, [bool]$allowChild) {
  for ($i=0; $i -lt 80; $i++) {
    $process.Refresh()
    if ($process.HasExited) { throw "Owned process exited before opening port $port" }
    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
    if ($listener) {
      $child = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)"
      if ($listener.LocalAddress -ne '127.0.0.1' -or
          ($listener.OwningProcess -ne $process.Id -and (!$allowChild -or $child.ParentProcessId -ne $process.Id))) {
        throw "Listener identity failed for port $port"
      }
      "Verified owned listener $port PID $($listener.OwningProcess)"
      return
    }
    Start-Sleep -Milliseconds 750
  }
  throw "Owned listener $port timed out"
}

try {
  'Redacted preflight: dotenv-free API and web mirrors; DATABASE_URL, DIRECT_URL and SHADOW_DATABASE_URL are owned embedded sentinels; test fixture obtains its own loopback PGlite socket. Provider settings stripped or disabled and local image storage substituted. No other database or backend address is permitted.'
  'API: node scripts/run-tests.mjs --fixture tests/support/pg062-rewrite.ts'
  $backend = Start-Process $node -ArgumentList 'scripts/run-tests.mjs','--fixture','tests/support/pg062-rewrite.ts' -WorkingDirectory $api -WindowStyle Hidden -PassThru -RedirectStandardOutput "$evidencePath/rewrite-express-stdout.txt" -RedirectStandardError "$evidencePath/rewrite-express-stderr.txt"
  Wait-OwnedListener $backend 51932 $false
  $null = $backend.Handle
  $backendVerified = $true
  'Next: node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 51931'
  $next = Start-Process $node -ArgumentList 'node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port','51931' -WorkingDirectory $web -WindowStyle Hidden -PassThru -RedirectStandardOutput "$evidencePath/rewrite-next-stdout.txt" -RedirectStandardError "$evidencePath/rewrite-next-stderr.txt"
  Wait-OwnedListener $next 51931 $true
  $null = $next.Handle
  foreach ($path in @('/settings','/login')) {
    "Warm owned Next.js route $path before timing Chromium assertions"
    $result = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:51931$path" -TimeoutSec 25
    if ($result.StatusCode -ne 200) { throw "Next.js route warm-up failed: $path" }
  }
  Push-Location -LiteralPath $web
  try {
    'Browser: node node_modules/@playwright/test/cli.js test e2e-integrated/settings/pg062-rewrite.spec.ts --config playwright.pg062.config.ts --project=chromium --workers=1'
    & $node node_modules/@playwright/test/cli.js test e2e-integrated/settings/pg062-rewrite.spec.ts --config playwright.pg062.config.ts --project=chromium --workers=1 --output "$evidencePath/rewrite-playwright"
    $exitCode = $LASTEXITCODE
    "Playwright numeric exit=$exitCode"
  } finally { Pop-Location }
} finally {
  if ($backendVerified) {
    $backend.Refresh()
    if (!$backend.HasExited) {
      try {
        $null = Invoke-WebRequest -UseBasicParsing -Method Post -Uri 'http://127.0.0.1:51932/__pg062/shutdown' -Headers @{ 'x-pg062-key' = $env:PG062_REWRITE_KEY } -TimeoutSec 5
        if ($backend.WaitForExit(5000)) { "Express numeric exit=$($backend.ExitCode)" }
      } catch { 'Graceful owned Express stop did not settle' }
    }
  }
  foreach ($process in @($next,$backend)) {
    if ($process) {
      $process.Refresh()
      if (!$process.HasExited) {
        & taskkill.exe /PID $process.Id /T /F
        "Owned process cleanup PID $($process.Id) exit=$LASTEXITCODE"
      }
      if ($process.WaitForExit(5000)) { "Owned standalone PID $($process.Id) numeric exit=$($process.ExitCode)" }
    }
  }
}
exit $exitCode
