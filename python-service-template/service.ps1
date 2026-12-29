#Requires -Version 5.1
param([string]$Action, [string]$Option)
$ErrorActionPreference = 'Stop'
if (-not $Action -or $Action -in @('help','-h','--help')) {
    Write-Output @'
Usage: .\service.ps1 <action> [argument]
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
if ($Action -in @('run','start','restart','cli','build')) {
    if ($PSBoundParameters.ContainsKey('Option') -and $Option -cnotin @('local','test','production')) { throw 'Invalid environment.' }
    # Windows PowerShell 5.1 maps an inherited empty string to null via $env:.
    $processEnv = [Environment]::GetEnvironmentVariables('Process')
    if ($processEnv.ContainsKey('APP_ENV')) {
        $selected = $processEnv['APP_ENV']
        if ($selected -cnotin @('local','test','production') -or ($Option -and $Option -cne $selected)) { [Console]::Error.WriteLine('Invalid or conflicting APP_ENV.'); exit 2 }
        $Option = $selected
    }
}
switch ($Action) {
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
. (Join-Path $PSScriptRoot 'scripts/windows/common.ps1')
. (Join-Path $PSScriptRoot 'scripts/windows/project.ps1')
Invoke-WindowsAction -Action $Action -Environment $environmentName -Mode $mode
