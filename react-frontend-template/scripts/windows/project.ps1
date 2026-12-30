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
    if (-not (Test-Path -LiteralPath $receiptPath)) { throw 'Run .\service.ps1 install for this Windows environment first.' }
    $receipt = Get-Content -Encoding UTF8 -LiteralPath $receiptPath -Raw | ConvertFrom-Json
    $arch = Invoke-Tool $script:Node @('-p', 'process.arch') -Capture
    if ($receipt.digest -ne (Get-Digest @('package.json', 'package-lock.json', '.npmrc')) -or $receipt.arch -ne $arch -or
        -not (Test-Path -LiteralPath (Join-Path $script:Root 'node_modules/vite/bin/vite.js') -PathType Leaf)) {
        throw 'Dependency mismatch; run .\service.ps1 install.'
    }
}
function Verify-Frontend {
    Assert-NodeReady
    if (-not $env:OPENAPI_SOURCE) { $env:OPENAPI_SOURCE = 'openapi/openapi.json' }
    Invoke-Npm @('run', 'api:check')
    Invoke-Npm @('run', 'typecheck'); Invoke-Npm @('run', 'lint'); Invoke-Npm @('run', 'lint:styles'); Invoke-Npm @('test')
}
function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    switch ($Action) {
        'install' {
            Get-NodeTools
            if ($CheckRegistry) { Write-Output 'Project npm/Corepack registry configuration is valid.'; return }
            if ($env:SETUP_LOCAL_UPDATE -eq '1') {
                $ready = $false
                try { Assert-NodeReady; $ready = $true } catch { $ready = $false }
                if ($ready) { Write-Output 'Windows dependencies are up to date; skipping reinstall.'; return }
            }
            Remove-Outputs @('node_modules')
            $installArgs = @('ci', '--include=dev', '--registry', $env:NPM_CONFIG_REGISTRY)
            if ($env:NPM_CACHE_DIR) { $installArgs += @('--cache', $env:NPM_CACHE_DIR, '--prefer-offline') }
            Invoke-Npm $installArgs
            $arch = Invoke-Tool $script:Node @('-p', 'process.arch') -Capture
            Write-Utf8 (Join-Path $script:Root 'node_modules/.windows-dependencies.json') (@{
                digest = Get-Digest @('package.json', 'package-lock.json', '.npmrc'); arch = $arch
            } | ConvertTo-Json)
        }
        'verify' { Verify-Frontend }
        'build' {
            Assert-NodeReady
            if (-not $script:Option) {
                Import-DataEnv (Join-Path $script:Root 'build.env')
                $Environment = if ($env:FRONTEND_BUILD_ENVIRONMENT) { $env:FRONTEND_BUILD_ENVIRONMENT } else { 'production' }
                if ($Environment -cnotin @('local','test','production')) { throw 'Invalid FRONTEND_BUILD_ENVIRONMENT.' }
            }
            if ($env:APP_ENV -and $env:APP_ENV -cne $Environment) { throw 'Conflicting APP_ENV.' }
            $null = Assert-SafePath (Join-Path $script:Root 'dist')
            $env:APP_ENV = $Environment
            Invoke-Npm @('run', 'build')
        }
        'start' {
            Assert-NodeReady
            $env:APP_ENV = $Environment
            $listen, $port, $health = (Invoke-Tool $script:Node @('scripts/check-dev.mjs') -Capture).Trim().Split(' ')
            Start-OwnedService $script:Node @('node_modules/vite/bin/vite.js', '--strictPort') `
                $listen ([int]$port) -HealthPath $health -Environment $Environment
        }
        'clean' { Remove-Outputs @('dist', '.vite', 'coverage', 'test-results', 'playwright-report', 'tsconfig.app.tsbuildinfo', 'tsconfig.node.tsbuildinfo'); Write-Output 'Frontend outputs cleaned; dependencies, configuration and runtime retained.' }
        default { throw 'Unsupported action.' }
    }
}
