$ErrorActionPreference = 'Stop'
if ($env:DOCKER_HOST -or ($env:DOCKER_CONTEXT -and $env:DOCKER_CONTEXT -ne 'desktop-linux')) {
  throw 'PG-056 refuses a Docker endpoint override'
}
$endpoint = docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}'
if ($LASTEXITCODE -or $endpoint -ne 'npipe:////./pipe/dockerDesktopLinuxEngine') {
  throw 'PG-056 requires the verified local Docker Desktop Linux engine'
}
foreach ($variable in @('DATABASE_URL','DIRECT_URL','SHADOW_DATABASE_URL','SHADOW_URL','NODE_OPTIONS','DOTENV_CONFIG_PATH','PGHOST','PGSERVICE','PGSERVICEFILE','TRUST_PROXY')) {
  Remove-Item -LiteralPath "Env:$variable" -ErrorAction SilentlyContinue
}
$env:SESSION_GEOLOCATION = 'disabled'
$env:NODE_ENV = 'test'
$attempt = 'pg056-' + [Guid]::NewGuid().ToString('N').Substring(0,12)
$volume = "$attempt-data"
$owner = 'pg056_owner'
$database = 'pg056_disposable'
$label = "converyn.qa.attempt=$attempt"
$env:POSTGRES_PASSWORD = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N').Substring(0,4)
$createdVolume = $false
$createdContainer = $false
$exitCode = 1

function Check-Native($message) {
  if ($LASTEXITCODE) { throw "$message (exit $LASTEXITCODE)" }
}

try {
  docker --context desktop-linux image inspect postgres:16 --format '{{.Id}}'
  Check-Native 'Local PostgreSQL 16 image unavailable'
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
  if ($identity -notmatch '^pg056_disposable\|pg056_owner\|16\d{4}$') { throw 'Unexpected catalog identity' }
  "Isolated catalog: $identity, attempt $attempt, TCP $binding"
  docker --context desktop-linux exec $attempt psql -X -v ON_ERROR_STOP=1 -U $owner -d $database -c "COMMENT ON DATABASE $database IS '$attempt'"
  Check-Native 'Mark task-owned catalog'
  $repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
  foreach ($migration in (Get-ChildItem -LiteralPath (Join-Path $repo 'apps/api/prisma/migrations') -Directory | Where-Object Name -Match '^\d' | Sort-Object Name)) {
    docker --context desktop-linux cp (Join-Path $migration.FullName 'migration.sql') "${attempt}:/tmp/pg056-migration.sql"
    Check-Native "Stage migration $($migration.Name)"
    docker --context desktop-linux exec $attempt psql -X -v ON_ERROR_STOP=1 -q -U $owner -d $database -f /tmp/pg056-migration.sql
    Check-Native "Apply migration $($migration.Name)"
  }
  $env:PG056_NATIVE_ATTEMPT = $attempt
  $env:PG056_NATIVE_PORT = $port
  $env:PG056_NATIVE_PASSWORD = $env:POSTGRES_PASSWORD
  $env:DATABASE_URL = "postgresql://${owner}:$($env:POSTGRES_PASSWORD)@127.0.0.1:${port}/${database}?sslmode=disable"
  $env:DIRECT_URL = $env:DATABASE_URL
  Push-Location (Join-Path $repo 'apps/api')
  try {
    node scripts/run-tests.mjs --test-isolation=none --test-reporter=tap tests/pg056-registration.postgres.integration.ts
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
  foreach ($variable in @('POSTGRES_PASSWORD','PG056_NATIVE_PASSWORD','DATABASE_URL','DIRECT_URL')) {
    Remove-Item -LiteralPath "Env:$variable" -ErrorAction SilentlyContinue
  }
  docker --context desktop-linux ps -a --filter "label=$label" --format '{{.Names}}'
  docker --context desktop-linux volume ls --filter "label=$label" --format '{{.Name}}'
}
exit $exitCode
