#Requires -Version 5.1
param([string]$Action, [string]$Option, [switch]$Json)
$ErrorActionPreference = 'Stop'
$shortActions = @('check','prepare','admin-init','db-inspect','db-prepare','db-migrate','db-validate')
function Write-StartupResult([int]$ExitCode, [string]$State) {
    $phase = if ($Action -in $shortActions) { $Action.ToLowerInvariant() } else { 'check' }
    $environment = if ($Option -in @('local','test','production')) { $Option.ToLowerInvariant() } else { 'local' }
    $r = [ordered]@{
        protocol=1; service='python-backend'; environment=$environment; phase=$phase
        status='ok'; code='ok'; missing=@(); next=''; databaseState='unknown'; adminState='unknown'; verified=@()
    }
    if ($ExitCode -eq 2) { $r.status='failed'; $r.code='invalid_arguments' }
    elseif ($ExitCode -eq 1) { $r.status='blocked'; $r.code='action_blocked'; $r.next='check' }
    elseif ($phase -eq 'check') { $r.verified=@('configuration','installation'); $r.next='prepare' }
    elseif ($phase -eq 'db-inspect' -and $State -in @('registered','unregistered')) {
        $r.databaseState=$State; $r.verified=@('target'); $r.next='db-prepare'
        if ($State -eq 'unregistered') { $r.status='pending'; $r.code='target_unregistered' }
    }
    elseif ($phase -eq 'db-migrate') { $r.databaseState='validated'; $r.verified=@('database'); $r.next='db-validate' }
    elseif ($State -eq 'external-pending') {
        $r.databaseState='external'; $r.adminState='pending'; $r.verified=@('target')
        $r.status='pending'; $r.code='admin_pending'; $r.next='admin-init'
    }
    elseif ($State -in @('external','oracle')) {
        $r.databaseState='external'; $r.next='start'
        if ($State -eq 'oracle') { $r.adminState='not_applicable' }
        else { $r.adminState='ready'; $r.verified=@('admin') }
    }
    elseif ($phase -in @('prepare','admin-init') -or $State -eq 'ready') {
        $r.databaseState='validated'; $r.adminState='ready'; $r.verified=@('database','admin'); $r.next='start'
    }
    elseif ($State -eq 'pending') {
        $r.databaseState='validated'; $r.adminState='pending'; $r.verified=@('database')
        $r.status='pending'; $r.code='admin_pending'; $r.next='admin-init'
    }
    else { $r.status='failed'; $r.code='protocol_error'; $ExitCode=2 }
    ConvertTo-Json -InputObject $r -Compress
    exit $ExitCode
}
function Invalid-Arguments {
    if ($Json) { Write-StartupResult 2 '' }
    [Console]::Error.WriteLine('Invalid arguments. See service.ps1 help.')
    exit 2
}
if ($Json -and $Action -notin $shortActions) { Invalid-Arguments }
if (-not $Action -or $Action -in @('help','-h','--help')) {
    Write-Output @'
Usage: .\service.ps1 <action> [argument] [-Json for short actions]
  setup | update [local]  (standalone source checkout, Python 3.13)
  install
  prepare | admin-init | db-inspect | db-prepare | db-migrate | db-validate [local|test]
  check | run | start | restart [local|test]
  stop | status | logs
  build [local|test|production]
  verify | clean
'@
    return
}
if ($args.Count) { Invalid-Arguments }
$mode = 'http'
$environmentName = 'local'
if ($Action -in $shortActions -or $Action -in @('setup','update','run','start','restart','build')) {
    if ($PSBoundParameters.ContainsKey('Option') -and $Option -cnotin @('local','test','production')) { Invalid-Arguments }
    # Windows PowerShell 5.1 maps an inherited empty string to null via $env:.
    $processEnv = [Environment]::GetEnvironmentVariables('Process')
    if ($processEnv.ContainsKey('APP_ENV')) {
        $selected = $processEnv['APP_ENV']
        if ($selected -cnotin @('local','test','production') -or ($Option -and $Option -cne $selected)) { Invalid-Arguments }
        $Option = $selected
    }
}
function Invoke-LocalSetup([string]$Phase) {
    foreach ($key in 'FIRST_ADMIN_FILE','FIRST_ADMIN_PASSWORD','DATABASE_MIGRATION_CREDENTIAL_FILE') {
        if ($processEnv.ContainsKey($key)) {
            [Console]::Error.WriteLine("Unset $key before local setup.")
            exit 2
        }
    }
    $script = Join-Path $PSScriptRoot 'scripts/setup_local.py'
    if (-not (Test-Path -LiteralPath $script -PathType Leaf)) {
        [Console]::Error.WriteLine('Standalone local setup script is unavailable in this directory.')
        exit 2
    }
    # Keep the terminal attached for the wizard and return its exact exit code.
    $PSNativeCommandUseErrorActionPreference = $false
    & python -I -B -X utf8 $script $Phase
    if ($LASTEXITCODE -ne 0 -or $Phase -in @('setup','update')) { exit $LASTEXITCODE }
}

function Test-StandaloneLocalSetup {
    if ($processEnv.ContainsKey('APP_ENV_FILE') -or
        -not (Test-Path -LiteralPath "$PSScriptRoot/scripts/setup_local.py" -PathType Leaf)) { return $false }
    if (-not (Test-Path -LiteralPath "$PSScriptRoot/.git") -and
        -not (Test-Path -LiteralPath "$PSScriptRoot/../.git")) {
        return $false
    }
    foreach ($dir in '.', '..', '../..') {
        if (Test-Path -LiteralPath "$PSScriptRoot/$dir/project-manifest.json") { return $false }
    }
    return $true
}

switch ($Action) {
    'setup' {
        if (($Option -and $Option -cne 'local') -or $processEnv.ContainsKey('APP_ENV_FILE')) {
            [Console]::Error.WriteLine('Setup requires local without APP_ENV_FILE.')
            exit 2
        }
        Invoke-LocalSetup setup
    }
    'update' {
        if (($Option -and $Option -cne 'local') -or $processEnv.ContainsKey('APP_ENV_FILE')) {
            [Console]::Error.WriteLine('Update requires local without APP_ENV_FILE.')
            exit 2
        }
        Invoke-LocalSetup update
    }
    'install' {
        if ($Option) { Invalid-Arguments }
    }
    { $_ -in @('prepare','admin-init','db-inspect','db-prepare','db-migrate','db-validate','check','run','start','restart') } {
        if ($Option -and $Option -notin @('local','test')) { Invalid-Arguments }
        if ($Option) { $environmentName = $Option.ToLowerInvariant() }
    }
    'build' {
        if ($Option -and $Option -notin @('local','test','production')) { Invalid-Arguments }
        $environmentName = if ($Option) { $Option.ToLowerInvariant() } else { 'production' }
    }
    { $_ -in @('stop','status','logs','clean','verify') } {
        if ($Option) { Invalid-Arguments }
    }
    default { Invalid-Arguments }
}
# Setup and update re-enter the controller for installation, so run them before taking the lock.
if ($Action -in @('run','start') -and $environmentName -eq 'local' -and (Test-StandaloneLocalSetup)) {
    Invoke-LocalSetup launch
}
. (Join-Path $PSScriptRoot 'scripts/windows/common.ps1')
. (Join-Path $PSScriptRoot 'scripts/windows/project.ps1')
if (-not $Json) {
    Invoke-WindowsAction -Action $Action -Environment $environmentName -Mode $mode
    return
}
$previous = $env:STARTUP_MACHINE_RESULT
$state = ''
$rc = 0
try {
    $env:STARTUP_MACHINE_RESULT = '1'
    Invoke-WindowsAction -Action $Action -Environment $environmentName -Mode $mode *>&1 | ForEach-Object {
        if ($_ -is [string] -and $_ -cmatch '^startup-v1 (ready|pending|registered|unregistered|external|external-pending|oracle)$') {
            $state = $Matches[1]
        }
    }
} catch { $rc = 1 }
finally { $env:STARTUP_MACHINE_RESULT = $previous }
Write-StartupResult $rc $state
