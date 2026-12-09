param(
  [Parameter(Mandatory=$true)][string]$Mirror,
  [Parameter(Mandatory=$true)][ValidateSet('Read','Capacity','Assignment')][string]$Selection
)
$ErrorActionPreference = 'Stop'
if ($env:DOCKER_HOST -or ($env:DOCKER_CONTEXT -and $env:DOCKER_CONTEXT -ne 'desktop-linux')) {
  throw 'PG-063 refuses a Docker endpoint override'
}
$endpoint = docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}'
if ($LASTEXITCODE -or $endpoint -ne 'npipe:////./pipe/dockerDesktopLinuxEngine') {
  throw 'PG-063 requires the verified local Docker Desktop Linux engine'
}
foreach ($variable in @('DATABASE_URL','DIRECT_URL','SHADOW_DATABASE_URL','SHADOW_URL','NODE_OPTIONS','DOTENV_CONFIG_PATH','PGHOST','PGSERVICE','PGSERVICEFILE','TRUST_PROXY')) {
  Remove-Item -LiteralPath "Env:$variable" -ErrorAction SilentlyContinue
}
foreach ($key in @(Get-ChildItem Env: | Where-Object { $_.Name -match 'SUPABASE|XENDIT|PAYMONGO|JWT_SECRET|SMTP|RESEND|SENDGRID|OPENAI|ANTHROPIC|AWS_' } | ForEach-Object Name)) {
  Remove-Item -LiteralPath "Env:$key"
}
$env:PAYROLL_LOCAL_SIMULATOR = 'false'
$env:PAYROLL_XENDIT_TEST_ENABLED = 'false'
$env:WORKFLOW_LOCAL_PAYMENT_SIMULATOR = 'false'
$env:SESSION_GEOLOCATION = 'disabled'
$env:TRUST_PROXY = '127.0.0.1'
$env:PG063_NATIVE_SELECTION = $Selection
$env:WORKFLOW_XENDIT_TEST_ENABLED = 'false'
$env:WORKFLOW_XENDIT_LIVE_ENABLED = 'false'
$env:NODE_ENV = 'test'
$workspace = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$owned = (Resolve-Path -LiteralPath $Mirror).Path
if ((Split-Path -Parent $owned) -ne $workspace -or (Split-Path -Leaf $owned) -notmatch '^\.pg063-native-[a-f0-9]{32}$' -or (Get-Item -LiteralPath "$owned/apps/api/src").LinkType -or (Test-Path "$owned/apps/api/.env")) {
  throw 'PG-063 native requires the owned dotenv-free API mirror'
}
$attempt = 'pg063-' + [Guid]::NewGuid().ToString('N').Substring(0,12)
$volume = "$attempt-data"
$owner = 'pg063_owner'
$database = 'pg063_disposable'
$label = "converyn.qa.attempt=$attempt"
$env:POSTGRES_PASSWORD = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N').Substring(0,4)
$createdVolume = $false
$createdContainer = $false
$exitCode = 1

function Check-Native($message) {
  if ($LASTEXITCODE) { throw "$message (exit $LASTEXITCODE)" }
}

try {
  'Provisioning preflight: verified Docker Desktop local named pipe, no datasource or shadow fallback, provider settings cleared or disabled, local ephemeral PostgreSQL bind only, pull disabled and labeled attempt-owned storage.'
  docker --context desktop-linux volume create --label $label $volume
  Check-Native 'Create PostgreSQL volume'
  $createdVolume = $true
  docker --context desktop-linux run --detach --pull=never --name $attempt --label $label --publish 127.0.0.1::5432 --mount "type=volume,source=$volume,target=/var/lib/postgresql/data" -e POSTGRES_PASSWORD -e "POSTGRES_USER=$owner" -e "POSTGRES_DB=$database" postgres:16
  Check-Native 'Provision PostgreSQL 16'
  $createdContainer = $true
  $inspection = docker --context desktop-linux inspect $attempt
  $owned = ($inspection | ConvertFrom-Json)[0]
  Check-Native 'Inspect PostgreSQL resource identity'
  if ($owned.Config.Labels.'converyn.qa.attempt' -ne $attempt -or $owned.Mounts[0].Name -ne $volume) { throw 'Container label or mount differs' }
  $ownedVolume = (docker --context desktop-linux volume inspect $volume | ConvertFrom-Json)[0]
  Check-Native 'Inspect owned volume'
  if ($ownedVolume.Labels.'converyn.qa.attempt' -ne $attempt) { throw 'Unexpected volume owner' }
  $binding = docker --context desktop-linux port $attempt 5432/tcp
  Check-Native 'Verify PostgreSQL binding'
  if ($binding -notmatch '^127\.0\.0\.1:(\d{4,5})$') { throw 'Unexpected native binding' }
  $port = $Matches[1]
  for ($check = 0; $check -lt 20; $check++) {
    docker --context desktop-linux exec $attempt pg_isready -h 127.0.0.1 -U $owner -d $database -q
    if (!$LASTEXITCODE) { break }
    Start-Sleep -Milliseconds 500
  }
  Check-Native 'PostgreSQL initialization'
  $identity = docker --context desktop-linux exec $attempt psql -X -v ON_ERROR_STOP=1 -At -U $owner -d $database -c "SELECT current_database(),current_user,current_setting('server_version_num')"
  Check-Native 'Confirm catalog identity'
  if ($identity -notmatch '^pg063_disposable\|pg063_owner\|16\d{4}$') { throw 'Unexpected catalog identity' }
  "Verified disposable PostgreSQL 16 catalog/role: $identity, attempt $attempt, TCP $binding, container label and volume match. DATABASE_URL and DIRECT_URL use the verified loopback endpoint; shadow and pg service overrides unset; providers disabled."
  docker --context desktop-linux exec $attempt psql -X -v ON_ERROR_STOP=1 -U $owner -d $database -c "COMMENT ON DATABASE $database IS '$attempt'"
  Check-Native 'Mark task-owned catalog'
  $repo = (Resolve-Path -LiteralPath $Mirror).Path
  foreach ($migration in (Get-ChildItem -LiteralPath (Join-Path $repo 'apps/api/prisma/migrations') -Directory | Where-Object Name -Match '^\d' | Sort-Object Name)) {
    docker --context desktop-linux cp (Join-Path $migration.FullName 'migration.sql') "${attempt}:/tmp/pg063-migration.sql"
    Check-Native "Stage migration $($migration.Name)"
    "Migration preflight: $attempt owns $volume; psql runs inside the marked disposable container against $database as $owner. File: $($migration.Name)"
    docker --context desktop-linux exec $attempt psql -X -v ON_ERROR_STOP=1 -q -U $owner -d $database -f /tmp/pg063-migration.sql
    Check-Native "Apply migration $($migration.Name)"
  }
  $env:PG063_NATIVE_ATTEMPT = $attempt
  $env:PG063_NATIVE_PORT = $port
  $env:PG063_NATIVE_PASSWORD = $env:POSTGRES_PASSWORD
  $env:DATABASE_URL = "postgresql://${owner}:$($env:POSTGRES_PASSWORD)@127.0.0.1:${port}/${database}?sslmode=disable"
  $env:DIRECT_URL = $env:DATABASE_URL
  Push-Location (Join-Path $repo 'apps/api')
  try {
    "Runtime command: node scripts/run-tests.mjs --fixture tests/support/pg063-workload-native.ts; selection=$Selection"
    node scripts/run-tests.mjs --fixture tests/support/pg063-workload-native.ts
    $exitCode = $LASTEXITCODE
  } finally { Pop-Location }
} finally {
  if ($createdContainer) {
    $inspection = docker --context desktop-linux inspect $attempt
    $value = ($inspection | ConvertFrom-Json)[0].Config.Labels.'converyn.qa.attempt'
    Check-Native 'Reverify cleanup container label'
    if ($value -ne $attempt) { throw 'Cleanup refused for unverified container' }
    docker --context desktop-linux rm -f $attempt
    Check-Native 'Remove task-owned container'
  }
  if ($createdVolume) {
    $inspection = docker --context desktop-linux volume inspect $volume
    $value = ($inspection | ConvertFrom-Json)[0].Labels.'converyn.qa.attempt'
    Check-Native 'Reverify cleanup volume label'
    if ($value -ne $attempt) { throw 'Cleanup refused for unverified volume' }
    docker --context desktop-linux volume rm $volume
    Check-Native 'Remove task-owned volume'
  }
  foreach ($variable in @('POSTGRES_PASSWORD','PG063_NATIVE_PASSWORD','DATABASE_URL','DIRECT_URL')) {
    Remove-Item -LiteralPath "Env:$variable" -ErrorAction SilentlyContinue
  }
  docker --context desktop-linux ps -a --filter "label=$label" --format '{{.Names}}'
  docker --context desktop-linux volume ls --filter "label=$label" --format '{{.Name}}'
}
exit $exitCode
