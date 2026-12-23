param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('start', 'stop')]
    [string]$Action,

    [Parameter(Position = 1)]
    [ValidateSet('local','test')]
    [string]$Environment = 'local'
)

$ErrorActionPreference = 'Stop'
$frontendRoot = Split-Path -Parent $PSScriptRoot
$runtimeDirectory = Join-Path $frontendRoot '.runtime'
$stateFile = Join-Path $runtimeDirectory 'dev.windows.json'
$standardLog = Join-Path $runtimeDirectory 'dev.log'
$errorLog = Join-Path $runtimeDirectory 'dev.error.log'

function Read-ServiceState {
    if (-not (Test-Path -LiteralPath $stateFile)) {
        return $null
    }
    try {
        return Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
    }
    catch {
        throw 'Frontend Windows service state is invalid; refusing to manage any process.'
    }
}

function Get-ManagedProcess([object]$State) {
    if ($null -eq $State -or $State.pid -notmatch '^\d+$') {
        return $null
    }
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($State.pid)" -ErrorAction SilentlyContinue
    if ($null -eq $process) {
        return $null
    }
    $expectedRoot = [IO.Path]::GetFullPath([string]$State.frontendRoot)
    if ($expectedRoot -ne [IO.Path]::GetFullPath($frontendRoot)) {
        throw 'Frontend service state belongs to another directory; refusing to manage it.'
    }
    $commandLine = [string]$process.CommandLine
    if ($commandLine -notmatch '(?i)npm(?:\.cmd)?["'']?\s+run\s+dev') {
        throw "PID $($State.pid) is not the managed frontend process; refusing to manage it."
    }
    return $process
}

if ($Action -eq 'stop') {
    $state = Read-ServiceState
    if ($null -eq $state) {
        Write-Output 'Frontend is not running.'
        exit 0
    }
    $process = Get-ManagedProcess $state
    if ($null -eq $process) {
        Remove-Item -LiteralPath $stateFile -Force
        Write-Output 'Frontend process is no longer running; removed stale service state.'
        exit 0
    }
    & taskkill.exe /PID ([string]$state.pid) /T /F | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to stop managed frontend PID $($state.pid)."
    }
    Remove-Item -LiteralPath $stateFile -Force
    Write-Output 'Frontend stopped.'
    exit 0
}

$environmentFile = Join-Path $frontendRoot ".env.$Environment"
$nodeModules = Join-Path $frontendRoot 'node_modules'
$lockStamp = Join-Path $nodeModules '.frontend-lock.sha256'
$packageLock = Join-Path $frontendRoot 'package-lock.json'

foreach ($requiredFile in @($environmentFile, $lockStamp, $packageLock)) {
    if (-not (Test-Path -LiteralPath $requiredFile)) {
        throw "Required frontend file is missing: $requiredFile"
    }
}
if (-not (Test-Path -LiteralPath $nodeModules -PathType Container)) {
    throw 'Frontend dependencies are missing. Run bash ./install.sh first.'
}
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -or -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'node.exe and npm.cmd are required.'
}

$sha256 = [Security.Cryptography.SHA256]::Create()
try {
    $lockStream = [IO.File]::OpenRead($packageLock)
    try {
        $currentLock = ([BitConverter]::ToString($sha256.ComputeHash($lockStream))).Replace('-', '').ToLowerInvariant()
    }
    finally {
        $lockStream.Dispose()
    }
}
finally {
    $sha256.Dispose()
}
$installedLock = (Get-Content -LiteralPath $lockStamp -Raw).Trim().ToLowerInvariant()
if ($currentLock -ne $installedLock) {
    throw 'Frontend dependencies do not match package-lock.json. Run bash ./install.sh before starting.'
}

$existingState = Read-ServiceState
if ($null -ne $existingState) {
    $existingProcess = Get-ManagedProcess $existingState
    if ($null -ne $existingProcess) {
        Write-Output "Frontend is already running with PID $($existingState.pid)."
        exit 0
    }
    Remove-Item -LiteralPath $stateFile -Force
}

$values = @{}
foreach ($line in Get-Content -LiteralPath $environmentFile) {
    if ($line -match '^\s*#' -or $line -notmatch '=') { continue }
    $name, $value = $line -split '=', 2
    $values[$name.Trim()] = $value.Trim()
}
$hostName = if ($values.FRONTEND_HOST) { $values.FRONTEND_HOST } else { '127.0.0.1' }
$port = if ($values.FRONTEND_PORT) { $values.FRONTEND_PORT } else { '8001' }

New-Item -ItemType Directory -Path $runtimeDirectory -Force | Out-Null
$previousAppEnvironment = [Environment]::GetEnvironmentVariable('APP_ENV', 'Process')
$previousServiceMarker = [Environment]::GetEnvironmentVariable('APP_PLATFORM_DEV_SERVICE', 'Process')
try {
    [Environment]::SetEnvironmentVariable('APP_ENV', $Environment, 'Process')
    [Environment]::SetEnvironmentVariable('APP_PLATFORM_DEV_SERVICE', 'frontend', 'Process')
    $process = Start-Process -FilePath (Get-Command npm.cmd).Source `
        -ArgumentList @('run', 'dev') `
        -WorkingDirectory $frontendRoot `
        -WindowStyle Hidden `
        -RedirectStandardOutput $standardLog `
        -RedirectStandardError $errorLog `
        -PassThru
}
finally {
    [Environment]::SetEnvironmentVariable('APP_ENV', $previousAppEnvironment, 'Process')
    [Environment]::SetEnvironmentVariable('APP_PLATFORM_DEV_SERVICE', $previousServiceMarker, 'Process')
}

@{
    pid = $process.Id
    frontendRoot = $frontendRoot
    environment = $Environment
} | ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding utf8

Start-Sleep -Seconds 1
if ($process.HasExited) {
    Remove-Item -LiteralPath $stateFile -Force
    $recentError = if (Test-Path -LiteralPath $errorLog) { Get-Content -LiteralPath $errorLog -Tail 30 } else { @() }
    throw "Frontend failed to start.`n$($recentError -join [Environment]::NewLine)"
}

Write-Output "Frontend started in $Environment environment with PID $($process.Id)."
Write-Output "Listen: http://${hostName}:$port"
Write-Output "Logs: $standardLog and $errorLog"
