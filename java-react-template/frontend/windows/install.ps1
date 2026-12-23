#Requires -Version 5.1
param([switch]$CheckRegistry)
$ErrorActionPreference = 'Stop'
if ($args.Count) { throw 'Unsupported arguments. Use Get-Help for supported parameters.' }
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot 'project.ps1')
Invoke-WindowsAction -Action 'install' -CheckRegistry:$CheckRegistry
