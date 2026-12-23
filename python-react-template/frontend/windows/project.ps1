# This file is a generation input and will be moved out of the shipped template.
$script:FrontendKind = 'python'
function Get-NodeTools {
    $script:Node = Require-Tool 'node.exe'
    $npmCmd = Require-Tool 'npm.cmd'
    $script:NpmCli = Join-Path (Split-Path -Parent $npmCmd) 'node_modules/npm/bin/npm-cli.js'
    if (-not (Test-Path -LiteralPath $script:NpmCli)) { throw 'npm CLI is missing beside npm.cmd.' }
    $version = Invoke-Tool $script:Node @('-p', 'process.versions.node.split(".")[0]') -Capture
    if ([int]$version -lt 22 -or [int]$version -ge 25) { throw 'Use the project baseline Node.js 22/24.' }
    $npmVersion = Invoke-Tool $script:Node @($script:NpmCli, '--version') -Capture
    if ([int]($npmVersion.Split('.')[0]) -notin @(10, 11)) { throw 'Use npm 10/11 as declared by package.json.' }
    $rc = Join-Path $script:Root '.npmrc'
    if (-not (Select-String -LiteralPath $rc -Pattern '^\s*registry\s*=' -Quiet)) { throw 'Project .npmrc must declare registry.' }
    Remove-Item Env:NPM_CONFIG_REGISTRY,Env:npm_config_registry -ErrorAction SilentlyContinue
    $registry = Invoke-Tool $script:Node @($script:NpmCli, 'config', 'get', 'registry') -Capture

    $uri = [Uri]$registry
    if ($uri.Scheme -notin @('https', 'http')) { throw 'Unsupported registry protocol.' }
    $env:NPM_CONFIG_REGISTRY = $registry; $env:COREPACK_NPM_REGISTRY = $registry
}
function Invoke-Npm([string[]]$Arguments) { Invoke-Tool $script:Node (@($script:NpmCli) + $Arguments) }
function Assert-NodeReady {
    Get-NodeTools
    $receiptPath = Join-Path $script:Root 'node_modules/.windows-dependencies.json'
    if (-not (Test-Path -LiteralPath $receiptPath)) { throw 'Run windows/install.ps1 for this Windows environment first.' }
    $receipt = Get-Content -Encoding UTF8 -LiteralPath $receiptPath -Raw | ConvertFrom-Json
    $arch = Invoke-Tool $script:Node @('-p', 'process.arch') -Capture
    if ($receipt.digest -ne (Get-Digest @('package.json', 'package-lock.json', '.npmrc')) -or $receipt.arch -ne $arch) { throw 'Dependency receipt mismatch; run windows/install.ps1.' }
}
function Verify-Frontend {
    Assert-NodeReady
    Invoke-Npm @('run', 'typecheck'); Invoke-Npm @('run', 'lint'); Invoke-Npm @('run', 'lint:styles'); Invoke-Npm @('test')
}
function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    switch ($Action) {
        'install' {
            Get-NodeTools
            if ($CheckRegistry) { Write-Output 'Project npm/Corepack registry configuration is valid.'; return }
            Remove-Outputs @('node_modules')
            $installArgs = @('ci', '--registry', $env:NPM_CONFIG_REGISTRY)
            if ($env:NPM_CACHE_DIR) { $installArgs += @('--cache', $env:NPM_CACHE_DIR, '--prefer-offline') }
            Invoke-Npm $installArgs
            $arch = Invoke-Tool $script:Node @('-p', 'process.arch') -Capture
            Write-Utf8 (Join-Path $script:Root 'node_modules/.windows-dependencies.json') (@{
                digest = Get-Digest @('package.json', 'package-lock.json', '.npmrc'); arch = $arch
            } | ConvertTo-Json)
            Write-Utf8 (Join-Path $script:Root 'node_modules/.frontend-lock.sha256') ((Get-FileHash -LiteralPath (Join-Path $script:Root 'package-lock.json') -Algorithm SHA256).Hash.ToLowerInvariant())
        }
        'verify' { Verify-Frontend }
        'build' {
            Assert-NodeReady
            $null = Assert-SafePath (Join-Path $script:Root 'dist')
            $env:APP_ENV = $Environment
            Invoke-Npm @('run', 'build')
            $dist = Join-Path $script:Root 'dist'
            $null = [IO.Directory]::CreateDirectory((Join-Path $dist 'integration'))
            Copy-Item -LiteralPath (Join-Path $script:Root 'public/integration/manifest.json') -Destination (Join-Path $dist 'integration/manifest.json') -Force
            if ($script:FrontendKind -eq 'python') {
                Copy-Item -LiteralPath (Join-Path $script:Root "runtime-config/runtime-config.$Environment.json") -Destination (Join-Path $dist 'runtime-config.json') -Force
            }
            Write-Utf8 (Join-Path $dist 'BUILD_ENV') "$Environment`n"
            Write-Manifest $dist
        }
        'start' {
            Assert-NodeReady
            Import-DataEnv (Join-Path $script:Root ".env.$Environment") -Required
            $env:APP_ENV = $Environment
            $listenHost = '127.0.0.1'; if ($env:FRONTEND_HOST) { $listenHost = $env:FRONTEND_HOST }
            $port = 8001; if ($script:FrontendKind -eq 'python') { $port = 8002 }; if ($env:FRONTEND_PORT) { $port = [int]$env:FRONTEND_PORT }
            # strictPort prevents a port conflict from silently selecting another endpoint.
            Start-OwnedService $script:Node @($script:NpmCli, 'run', 'dev', '--', '--strictPort') $listenHost $port -Environment $Environment
        }
        'clean' { Remove-Outputs @('dist', '.vite', 'coverage', 'test-results', 'playwright-report', 'tsconfig.app.tsbuildinfo', 'tsconfig.node.tsbuildinfo'); Write-Output 'Frontend outputs cleaned; dependencies, configuration and runtime retained.' }
        default { throw 'Unsupported action.' }
    }
}
