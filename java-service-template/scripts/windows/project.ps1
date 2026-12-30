. (Join-Path $PSScriptRoot 'jar.ps1')
$script:JarModules = @('.')

function Get-MavenInputs {
    $lines = foreach ($name in @('pom.xml', '.mvn/maven-settings.xml')) {
        $file = Assert-SafePath (Join-Path $script:Root $name)
        if (-not [IO.File]::Exists($file)) { throw 'Missing Maven build input.' }
        $name + ':' + [Convert]::ToBase64String([IO.File]::ReadAllBytes($file))
    }
    return $lines -join "`n"
}

function Get-MavenReceipt {
    $path = Assert-SafePath (Join-Path $script:Runtime 'maven-inputs')
    $item = Get-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
    if ($item -and ($item.LinkType -or $item.PSIsContainer)) { throw 'Refusing a linked Maven receipt.' }
    return $path
}

function Save-MavenInputs([string]$Value) {
    $path = Get-MavenReceipt
    $tmp = Assert-SafePath (Join-Path $script:Runtime ([IO.Path]::GetRandomFileName()))
    $stream = [IO.FileStream]::new($tmp, 'CreateNew', 'Write', 'None')
    try {
        try {
            $bytes = $script:Utf8.GetBytes($Value)
            $stream.Write($bytes, 0, $bytes.Length)
        } finally { $stream.Dispose() }
        if ([IO.File]::Exists($path)) { [IO.File]::Replace($tmp, $path, [NullString]::Value) }
        else { [IO.File]::Move($tmp, $path) }
    } finally {
        if ([IO.File]::Exists($tmp)) { [IO.File]::Delete($tmp) }
    }
}

function Assert-MavenInstalled {
    $path = Get-MavenReceipt
    if (-not [IO.File]::Exists($path) -or [IO.File]::ReadAllText($path) -cne (Get-MavenInputs)) {
        throw 'Missing or outdated Maven inputs. Run service.ps1 install first.'
    }
}

function Get-MavenTools {
    $mvn = Require-Tool 'mvn.cmd'
    $mavenHome = Split-Path -Parent (Split-Path -Parent $mvn)
    if ($env:JAVA_HOME) { $java = Join-Path $env:JAVA_HOME 'bin/java.exe' }
    else { $java = Require-Tool 'java.exe' }
    if (-not (Test-Path -LiteralPath (Join-Path (Split-Path -Parent $java) 'javac.exe'))) { throw 'A complete JDK is required, including javac.exe.' }
    $boot = @(Get-ChildItem -LiteralPath (Join-Path $mavenHome 'boot') -Filter 'plexus-classworlds-*.jar')
    if ($boot.Count -ne 1) { throw 'Expected a complete Maven 3.9.x installation.' }
    $script:Java = $java
    # Launch Maven's Java entry directly, so paths and arguments never pass through cmd.exe.
    $script:MavenPrefix = @()
    if ($env:MAVEN_OPTS) { $script:MavenPrefix += @($env:MAVEN_OPTS -split '\s+' | Where-Object { $_ }) }
    $script:MavenPrefix += @('-classpath', $boot[0].FullName, "-Dclassworlds.conf=$mavenHome/bin/m2.conf", "-Dmaven.home=$mavenHome",
        "-Dmaven.multiModuleProjectDirectory=$script:Root", 'org.codehaus.plexus.classworlds.launcher.Launcher')
    $version = Invoke-Tool $java ($script:MavenPrefix + @('--version')) -Capture
    $script:MavenVersion = $version
    if ($version -notmatch 'Apache Maven 3\.9\.\d+(?:\s|$)' -or $version -notmatch 'Java version: 17\.') { throw 'Use JDK 17 and Maven 3.9.x; the build image pins 17.0.20 and 3.9.16.' }
    $script:MavenArgs = @('--batch-mode', '--no-transfer-progress')
    if ($env:MAVEN_ARGS) { $script:MavenArgs += @($env:MAVEN_ARGS -split '\s+' | Where-Object { $_ }) }
    else { $script:MavenArgs += @('--settings', (Join-Path $script:Root '.mvn/maven-settings.xml')) }
}
function Invoke-Maven([string[]]$Arguments) { Invoke-Tool $script:Java ($script:MavenPrefix + $script:MavenArgs + $Arguments) }
function New-RunJar([string]$Path) {
    # The current JVM may hold a JAR open. Stage a different file before restart.
    $source = Assert-SafePath (Join-Path $script:Root $Path)
    $target = Split-Path -Parent $source
    $destination = Assert-SafePath (Join-Path $target 'run-0.jar')
    $state = Read-State
    if ($state) {
        $specPath = Assert-SafePath (Join-Path $script:Runtime ($state.token + '.json'))
        $spec = Get-Content -LiteralPath $specPath -Encoding UTF8 -Raw | ConvertFrom-Json
        if ($spec.arguments -contains $destination) { $destination = Assert-SafePath (Join-Path $target 'run-1.jar') }
    }
    [IO.File]::Copy($source, $destination, $true)
    return $destination
}
function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    if ($CheckRegistry) { throw '-CheckRegistry is only supported by frontend installation.' }
    if ($Action -eq 'clean') { Remove-Outputs @('dist', 'target'); return }
    if ($Action -eq 'install' -and $env:SETUP_LOCAL_UPDATE -eq '1') {
        $ready = $false
        try { Assert-MavenInstalled; $ready = $true } catch { $ready = $false }
        if ($ready) { Write-Output 'Maven dependencies are up to date; skipping reinstall.'; return }
    }
    Get-MavenTools
    $jar = 'target/java-service-template.jar'
    switch ($Action) {
        'install' {
            $inputs = Get-MavenInputs
            Save-MavenInputs 'installing'
            Invoke-Maven @('-DskipTests', 'test-compile')
            if ($inputs -cne (Get-MavenInputs)) { throw 'Maven inputs changed during install. Repeat installation.' }
            Save-MavenInputs $inputs
        }
        'verify' { Invoke-Maven @('verify') }
        'build' {
            Invoke-JarPackage $jar
            $dist = Assert-SafePath (Join-Path $script:Root 'dist')
            $null = [IO.Directory]::CreateDirectory($dist)
            foreach ($name in @('app.jar', 'startup.json', 'README.md')) { $null = Assert-SafePath (Join-Path $dist $name) }
            [IO.File]::Copy((Join-Path $script:Root $jar), (Join-Path $dist 'app.jar'), $true)
            [IO.File]::Copy((Join-Path $script:Root 'startup.json'), (Join-Path $dist 'startup.json'), $true)
            [IO.File]::Copy((Join-Path $script:Root 'docs/operations.md'), (Join-Path $dist 'README.md'), $true)
        }
        'start' {
            Invoke-JarPackage $jar -Reuse
            $runJar = New-RunJar $jar
            $listener = Invoke-Tool $script:Java @('-jar', $runJar, '--listener') -Capture
            if ($listener -notmatch '^([a-zA-Z0-9_.:-]+) ([0-9]+)$') { throw 'Invalid listener.' }
            Start-OwnedService $script:Java @('-jar', $runJar) $Matches[1] ([int]$Matches[2]) '/health' -Environment $Environment
        }
        default { throw 'Unsupported action.' }
    }
}
