function Get-PythonEnvironment {
    $script:Venv = Join-Path $script:Root '.venv-windows'
    # An explicit environment outside the source tree is allowed, but may never be cleaned by these scripts.
    if (Test-Path -LiteralPath $script:Venv) {
        if ((Get-Item -LiteralPath $script:Venv -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing a linked virtual environment.' }
    }
    $script:Python = Join-Path $script:Venv 'Scripts/python.exe'
    $env:UV_PROJECT_ENVIRONMENT = $script:Venv
    $env:PYTHONPATH = Join-Path $script:Root 'src'
    $env:PYTHONUTF8 = '1'
    $env:UV_NO_PYTHON_DOWNLOADS = '1'
    $script:Uv = Require-Tool 'uv.exe'
}

$script:DependencyInputs = @('pyproject.toml', 'uv.lock')

function Assert-PythonReady {
    Get-PythonEnvironment
    if (-not (Test-Path -LiteralPath $script:Python)) { throw 'Run service.ps1 install first in this Windows environment.' }
    foreach ($name in $script:DependencyInputs) {
        $receipt = Join-Path $script:Venv ".installed-$name"
        $inputFile = Join-Path $script:Root $name
        if (-not (Test-Path -LiteralPath $receipt -PathType Leaf) -or [IO.File]::ReadAllText($receipt) -cne [IO.File]::ReadAllText($inputFile)) {
            throw 'Dependency metadata changed or receipt is missing; run service.ps1 install.'
        }
    }
    Invoke-Tool $script:Python @('-c', 'import sys; assert sys.platform == "win32" and sys.version_info[:2] == (3,13)')
}

function Install-Python([string]$Mode) {
    Get-PythonEnvironment
    if ((Test-Path -LiteralPath $script:Venv) -and -not (Test-Path -LiteralPath $script:Python)) { throw 'Incompatible Windows virtual environment; preserve it and choose a fresh directory.' }
    if (-not (Test-Path -LiteralPath $script:Python)) {
        Invoke-Tool $script:Uv @('venv', '--python', '3.13', '--no-python-downloads', $script:Venv)
    }
    Invoke-Tool $script:Python @('-c', 'import sys; assert sys.platform == "win32" and sys.version_info[:2] == (3,13)')
    Invoke-Tool $script:Python @('scripts/check_dependency_lock.py', '--project', $script:Root)
    Invoke-Tool $script:Uv @('lock', '--check', '--offline')
    $requirements = Join-Path $script:Runtime 'requirements.windows.txt'
    $export = @('export', '--quiet', '--offline', '--frozen', '--all-groups', '--no-emit-project', '--no-header', '--no-annotate', '--format', 'requirements.txt', '--output-file', $requirements)
    Invoke-Tool $script:Uv $export
    if (Select-String -LiteralPath $requirements -Pattern '://| @ |^-e |^[./~]|^--' -Quiet) { throw 'Only hashed registry dependencies are supported.' }
    # Synchronize only from the committed lock export; never resolve or upgrade dependencies here.
    Invoke-Tool $script:Uv @('pip', 'sync', '--python', $script:Python, '--require-hashes', $requirements)
    Invoke-Tool $script:Uv @('pip', 'check', '--python', $script:Python)
    foreach ($name in $script:DependencyInputs) {
        $receipt = Join-Path $script:Venv ".installed-$name"
        if ((Test-Path -LiteralPath $receipt) -and ((Get-Item -LiteralPath $receipt -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Refusing a linked dependency receipt.'
        }
        Copy-Item -LiteralPath (Join-Path $script:Root $name) -Destination $receipt
    }
    [IO.File]::WriteAllText((Join-Path $script:Venv '.service-mode'), $Mode, $script:Utf8)
    Write-Output 'Windows Python dependencies installed from uv.lock.'
}

function Verify-Python {
    Assert-PythonReady
    Invoke-Tool $script:Uv @('lock', '--check', '--offline')
    Invoke-Tool $script:Python @('scripts/check_dependency_lock.py', '--project', $script:Root)
    Invoke-Tool $script:Python @('-m', 'ruff', 'check', '.')
    Invoke-Tool $script:Python @('-m', 'pytest', '-q')
    if (Test-Path -LiteralPath (Join-Path $script:Root 'tests-template')) {
        Invoke-Tool $script:Python @('-m', 'pytest', 'tests-template', '-q')
    }
}

function Build-PythonBackend([string]$Environment) {
    Assert-PythonReady
    Invoke-Tool $script:Uv @('lock', '--check', '--offline')
    Invoke-Tool $script:Python @('scripts/check_dependency_lock.py', '--project', $script:Root)
    Import-DataEnv (Join-Path $script:Root 'build.env') -Required
    $dependencyMode = $env:BACKEND_DEPENDENCY_MODE
    if ($dependencyMode -notin @('wheels', 'index')) { throw 'BACKEND_DEPENDENCY_MODE must be wheels or index.' }
    Remove-Outputs @('dist')
    $dist = Join-Path $script:Root 'dist'
    Invoke-Tool $script:Python @('scripts/package.py', $dist, $Environment, $dependencyMode, $script:Uv)
    if ($dependencyMode -eq 'wheels') {
        $wheelScript = Join-Path $PSScriptRoot 'collect_linux_wheels.py'
        $basePython = Require-Tool 'python.exe'
        Invoke-Tool $basePython @('-c', 'import pip; import sys; assert sys.version_info[:2] == (3,13)')
        Invoke-Tool $script:Python @($wheelScript, (Join-Path $dist 'requirements.txt'), (Join-Path $dist 'wheels'), $basePython)
    }
    Write-Output "Python backend artifact created ($dependencyMode)."
}

function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    if ($CheckRegistry) { throw '-CheckRegistry is only supported by frontend installation.' }
    switch ($Action) {
        'install' { Install-Python $Mode }
        'verify' { Verify-Python }
        'build' { Build-PythonBackend $Environment }
        'clean' {
            $targets = @('dist', '.pytest_cache', '.ruff_cache', '.mypy_cache', '__pycache__')
            foreach ($folder in @('src', 'scripts', 'tests', 'tests-template')) {
                $path = Assert-SafePath (Join-Path $script:Root $folder)
                if (Test-Path -LiteralPath $path) {
                    $targets += @(Get-ChildItem -LiteralPath $path -Directory -Recurse -Filter '__pycache__' | ForEach-Object { $_.FullName.Substring($script:Root.Length + 1) })
                }
            }
            Remove-Outputs $targets
            Write-Output 'Build/check outputs removed; configuration, virtual environment and runtime retained.'
        }
        { $_ -in @('prepare','admin-init','db-inspect','db-prepare','db-migrate','db-validate','check') } {
            $env:PYTHONDONTWRITEBYTECODE = '1'
            Assert-PythonReady
            Import-DataEnv (Join-Path $script:Root ".env.$Environment.local")
            Import-DataEnv (Join-Path $script:Root '.env.private')
            Import-DataEnv (Join-Path $script:Root ".env.$Environment") -Required
            if ($env:APP__ENV -cne $Environment) { throw 'Conflicting APP__ENV.' }
            if ($Action -ne 'check') {
                & $script:Python -B -m app.bootstrap.database $Action
                if ($LASTEXITCODE) { throw 'Database action failed.' }
                return
            }
            Invoke-Tool $script:Python @('scripts/check_config.py', $Environment)
            Write-Output 'Configuration and installation checked. External resources not contacted.'
        }
        'start' {
            Remove-Item Env:FIRST_ADMIN_FILE, Env:DATABASE_MIGRATION_CREDENTIAL_FILE -ErrorAction SilentlyContinue
            Assert-PythonReady
            Import-DataEnv (Join-Path $script:Root ".env.$Environment") -Required
            $details = (Invoke-Tool $script:Python @('scripts/check_config.py', $Environment) -Capture) -split "\r?\n"
            if (@($details).Count -ne 2) { throw 'Application configuration validation failed.' }
            Invoke-Tool $script:Python @('-c', 'import uvicorn, app.bootstrap.init_app')
            $listenHost = [string]$details[0]; $port = [int]$details[1]
            $argsList = @('-m', 'uvicorn', 'app.main:app', '--app-dir', (Join-Path $script:Root 'src'), '--host', $listenHost, '--port', [string]$port)
            if ($Environment -eq 'local') { $argsList += '--reload' }
            Start-OwnedService $script:Python $argsList $listenHost $port '/health/readiness' -Environment $Environment
        }
        default { throw 'Unsupported action.' }
    }
}
