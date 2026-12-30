. (Join-Path $PSScriptRoot 'jar.ps1')
$script:JarModules = @('app-common','app-core','app-system','app-business','app-server')

function Get-MavenInputs {
    # Compare the exact public inputs used by this installation. Keep Windows state separate from Linux.
    $poms = @($script:JarModules | ForEach-Object { "$_/pom.xml" })
    $lines = foreach ($name in @('pom.xml') + $poms + '.mvn/maven-settings.xml') {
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
            $stream.Write($bytes,0,$bytes.Length)
        } finally { $stream.Dispose() }
        if ([IO.File]::Exists($path)) { [IO.File]::Replace($tmp,$path,[NullString]::Value) }
        else { [IO.File]::Move($tmp,$path) }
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
function Get-BackendListener([string]$Jar) {
    if (-not (Test-Path -LiteralPath $Jar -PathType Leaf)) { throw 'Missing application JAR. Run service.ps1 build.' }
    $listener = Invoke-Tool $script:Java @('-jar', $Jar, '--listener') -Capture
    if ($listener -cnotmatch '^([a-zA-Z0-9_.:-]+) ([1-9][0-9]{0,4})$') { throw 'Invalid listener.' }
    return @($Matches[1], [int]$Matches[2])
}

function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    if ($CheckRegistry) { throw '-CheckRegistry is only supported by frontend installation.' }
    if ($Action -eq 'clean') {
        Remove-Outputs @('app-server/target', 'app-core/target', 'app-common/target', 'app-system/target', 'app-business/target')
        return
    }
    if ($Action -eq 'install' -and $env:SETUP_LOCAL_UPDATE -eq '1') {
        $ready = $false
        try { Assert-MavenInstalled; $ready = $true } catch { $ready = $false }
        if ($ready) { Write-Output 'Maven dependencies are up to date; skipping reinstall.'; return }
    }
    if ($Action -in @('prepare','build','start')) { Assert-MavenInstalled }
    Get-MavenTools
    $jar = 'app-server/target/java-backend-template.jar'
    switch ($Action) {
        { $_ -in @('prepare','admin-init','db-inspect','db-prepare','db-migrate','db-validate') } {
            if ($env:APP_ENV -cne $Environment) { throw 'Conflicting APP_ENV.' }
            if ($Action -eq 'prepare') { Invoke-JarPackage $jar -Reuse }
            if (-not (Test-Path -LiteralPath $jar)) { throw 'Build the application JAR first.' }
            # JDK 17 uses the console input code page for prompts. PowerShell can switch only output to UTF-8.
            $previousInput = $null
            try {
                if ($env:STARTUP_MACHINE_RESULT -ne '1' -and -not [Console]::IsInputRedirected -and
                    [Console]::OutputEncoding.CodePage -eq 65001 -and [Console]::InputEncoding.CodePage -ne 65001) {
                    $previousInput = [Console]::InputEncoding
                    [Console]::InputEncoding = [Console]::OutputEncoding
                }
                & $script:Java -jar $jar "--startup-action=$Action"
                if ($LASTEXITCODE) { throw 'Database action failed.' }
            } finally {
                if ($null -ne $previousInput) { [Console]::InputEncoding = $previousInput }
            }
        }
        'check' {
            Assert-MavenInstalled
            $null = Get-BackendListener $jar
            Write-Output 'Configuration and toolchain checked. Database and external resources not contacted.'
        }
        'install' {
            $inputs = Get-MavenInputs
            Save-MavenInputs 'installing'
            Invoke-Maven @('--update-snapshots', 'dependency:go-offline')
            Invoke-JarPackage $jar
            if ($inputs -cne (Get-MavenInputs)) { throw 'Maven inputs changed during install. Repeat installation.' }
            Save-MavenInputs $inputs
        }
        'verify' {
            foreach ($path in @('app-system/src/main/resources/mapper', 'app-core/src/main/resources/cache', 'app-business/src/main/resources/mapper')) {
                $files = @(Get-ChildItem -LiteralPath (Join-Path $script:Root $path) -File -Recurse -Filter '*.xml')
                if ($files -and ($files | Select-String -Pattern '(?i)sysdate\s*\(|ifnull\s*\(|find_in_set\s*\(|date_format\s*\(|insert\s+ignore|`[^`]+`' -List | Select-Object -First 1)) { throw 'MySQL-specific SQL remains in a PostgreSQL/Oracle mapper.' }
            }
            Invoke-Maven @('verify')
        }
        'build' { Invoke-JarPackage $jar }
        'start' {
            Remove-Item Env:FIRST_ADMIN_FILE -ErrorAction SilentlyContinue
            Invoke-JarPackage $jar -Reuse
            $runJar = New-RunJar $jar
            $bind, $port = Get-BackendListener $runJar
            Start-OwnedService $script:Java @('-jar', $runJar) $bind $port '/api/actuator/health/readiness' -Environment $Environment
        }
        default { throw 'Unsupported action.' }
    }
}
