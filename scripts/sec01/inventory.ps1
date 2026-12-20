$ErrorActionPreference='Stop'
if ($env:DOCKER_HOST -or $env:DOCKER_CONTEXT -or $env:DOCKER_CONFIG) {throw 'Docker override'}
if ((docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}') -ne 'npipe:////./pipe/dockerDesktopLinuxEngine'){throw 'context'}
$items=@()
foreach($kind in 'container','network','volume','image'){
$list=if($kind -eq 'volume'){docker --context desktop-linux volume ls -q}elseif($kind -eq 'network'){docker --context desktop-linux network ls -q --no-trunc}else{docker --context desktop-linux $kind ls -q -a --no-trunc}
$items+=@($list | ForEach-Object { if($_){$_} })
if($LASTEXITCODE){throw $kind}
Write-Output "$kind $(@($list).Count)"
}
[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes((($items|Sort-Object) -join '|')))).Replace('-','')
