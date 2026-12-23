#Requires -Version 5.1
param()
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot 'project.ps1')
Invoke-WindowsAction -Action 'toolchain'
