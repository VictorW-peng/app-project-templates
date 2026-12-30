#Requires -Version 5.1
param([string]$Action, [string]$Option)
$ErrorActionPreference = 'Stop'
if (-not $Action -or $Action -in @('help','-h','--help')) {
    Write-Output @'
Usage: .\service.ps1 <action> [argument]
  setup | update [local]  (standalone source checkout, Python 3.13)
  install [http|cli]
  run | start | restart [local|test]
  stop | status | logs
  build [local|test|production]
  verify | clean
  cli [local|test]
'@
    return
}
if ($args.Count) { throw 'Unexpected arguments. See service.ps1 help.' }
$mode = 'http'
$environmentName = 'local'
if ($Action -in @('setup','update','run','start','restart','cli','build')) {
    if ($PSBoundParameters.ContainsKey('Option') -and $Option -cnotin @('local','test','production')) { throw 'Invalid environment.' }
    # Windows PowerShell 5.1 maps an inherited empty string to null via $env:.
    $processEnv = [Environment]::GetEnvironmentVariables('Process')
    if ($processEnv.ContainsKey('APP_ENV')) {
        $selected = $processEnv['APP_ENV']
        if ($selected -cnotin @('local','test','production') -or ($Option -and $Option -cne $selected)) { [Console]::Error.WriteLine('Invalid or conflicting APP_ENV.'); exit 2 }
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
        if ($Option) {
            if ($Option -notin @('http','cli')) { throw 'Expected http or cli.' }
            $mode = $Option
        }
    }
    { $_ -in @('run','start','restart','cli') } {
        if ($Option -and $Option -notin @('local','test')) { throw 'Windows runtime supports local and test only.' }
        if ($Option) { $environmentName = $Option.ToLowerInvariant() }
        if ($Action -eq 'cli') { $mode = 'cli' }
    }
    'build' {
        if ($Option -and $Option -notin @('local','test','production')) { throw 'Invalid build environment.' }
        $environmentName = if ($Option) { $Option.ToLowerInvariant() } else { 'production' }
    }
    { $_ -in @('stop','status','logs','clean','verify') } {
        if ($Option) { throw 'This command takes no arguments.' }
    }
    default { throw 'Unknown command. See service.ps1 help.' }
}
# Setup and update re-enter the controller for installation, so run them before taking the lock.
if ($Action -in @('run','start') -and $environmentName -eq 'local' -and (Test-StandaloneLocalSetup)) {
    Invoke-LocalSetup launch
}
. (Join-Path $PSScriptRoot 'scripts/windows/common.ps1')
. (Join-Path $PSScriptRoot 'scripts/windows/project.ps1')
Invoke-WindowsAction -Action $Action -Environment $environmentName -Mode $mode
