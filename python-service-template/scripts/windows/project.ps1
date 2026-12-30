function Get-PythonEnvironment {
    $script:Venv = Join-Path $script:Root '.venv-windows'
    if ($env:SERVICE_VENV) { $script:Venv = [IO.Path]::GetFullPath($env:SERVICE_VENV) }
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

$script:DependencyInputs = @('pyproject.toml', 'uv.lock', 'uv.toml')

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
    if ($env:SETUP_LOCAL_UPDATE -eq '1') {
        $ready = $false
        try { Assert-PythonReady; $ready = $true } catch { $ready = $false }
        if ($ready) { Write-Output 'Windows Python dependencies are up to date; skipping reinstall.'; return }
    }
    Get-PythonEnvironment
    if ($env:SETUP_LOCAL_UPDATE -eq '1') {
        $modePath = Join-Path $script:Venv '.service-mode'
        if ((Test-Path -LiteralPath $modePath -PathType Leaf) -and
            -not ((Get-Item -LiteralPath $modePath -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -and
            (Get-Content -Encoding UTF8 -LiteralPath $modePath -Raw).Trim() -ceq 'cli') {
            $Mode = 'cli'
        }
    }
    if ((Test-Path -LiteralPath $script:Venv) -and -not (Test-Path -LiteralPath $script:Python)) { throw 'Incompatible Windows virtual environment; preserve it and choose a fresh directory.' }
    if (-not (Test-Path -LiteralPath $script:Python)) {
        Invoke-Tool $script:Uv @('venv', '--python', '3.13', '--no-python-downloads', $script:Venv)
    }
    Invoke-Tool $script:Python @('-c', 'import sys; assert sys.platform == "win32" and sys.version_info[:2] == (3,13)')
    Invoke-Tool $script:Uv @('lock', '--check', '--offline')
    $requirements = Join-Path $script:Runtime 'requirements.windows.txt'
    $export = @('export', '--quiet', '--offline', '--frozen', '--all-groups', '--no-emit-project', '--no-header', '--no-annotate', '--format', 'requirements.txt', '--output-file', $requirements)
    if ($Mode -eq 'http') { $export += @('--extra', 'http') }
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
    Invoke-Tool $script:Python @('-m', 'ruff', 'check', 'src', 'scripts', 'tests')
    Invoke-Tool $script:Python @('-m', 'pytest', '-q')
}

function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    if ($CheckRegistry) { throw '-CheckRegistry is only supported by frontend installation.' }
    switch ($Action) {
        'install' { Install-Python $Mode }
        'verify' { Verify-Python }
        'build' {
            Assert-PythonReady
            Invoke-Tool $script:Uv @('lock', '--check', '--offline')
            Invoke-Tool $script:Python @('scripts/package.py')
        }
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
        { $_ -in @('cli','start') } {
            Assert-PythonReady
            Invoke-Tool $script:Python @('-m', 'service_app', 'check-config')
            if ($Action -eq 'cli') { return }
            if ((Get-Content -Encoding UTF8 -LiteralPath (Join-Path $script:Venv '.service-mode') -Raw).Trim() -ne 'http') { throw 'HTTP mode required; run service.ps1 install http.' }
            $listener = Invoke-Tool $script:Python @('-m', 'service_app', 'listener') -Capture
            if ($listener -notmatch '^([a-zA-Z0-9_.:-]+) ([0-9]+)$') { throw 'Invalid listener.' }
            Start-OwnedService $script:Python @('-m', 'service_app', 'serve') $Matches[1] ([int]$Matches[2]) '/health' -Environment $Environment
        }
        default { throw 'Unsupported action.' }
    }
}
