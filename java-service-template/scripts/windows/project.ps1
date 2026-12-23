function Get-MavenTools {
    $mvn = Require-Tool 'mvn.cmd'
    $mavenHome = Split-Path -Parent (Split-Path -Parent $mvn)
    if ($env:JAVA_HOME) { $java = Join-Path $env:JAVA_HOME 'bin/java.exe' }
    else { $java = Require-Tool 'java.exe' }
    if (-not (Test-Path -LiteralPath (Join-Path (Split-Path -Parent $java) 'javac.exe'))) { throw 'A complete JDK is required, including javac.exe.' }
    $boot = @(Get-ChildItem -LiteralPath (Join-Path $mavenHome 'boot') -Filter 'plexus-classworlds-*.jar')
    if ($boot.Count -ne 1) { throw 'Expected a complete Maven 3.9.16 installation.' }
    $script:Java = $java
    # Launch Maven's Java entry directly, so paths and arguments never pass through cmd.exe.
    $script:MavenPrefix = @()
    if ($env:MAVEN_OPTS) { $script:MavenPrefix += @($env:MAVEN_OPTS -split '\s+' | Where-Object { $_ }) }
    $script:MavenPrefix += @('-classpath', $boot[0].FullName, "-Dclassworlds.conf=$mavenHome/bin/m2.conf", "-Dmaven.home=$mavenHome",
        "-Dmaven.multiModuleProjectDirectory=$script:Root", 'org.codehaus.plexus.classworlds.launcher.Launcher')
    $version = Invoke-Tool $java ($script:MavenPrefix + @('--version')) -Capture
    if ($version -notmatch 'Apache Maven 3\.9\.16(?:\s|$)' -or $version -notmatch 'Java version: 17\.0\.20(?:,|\s|$)') { throw 'Use JDK 17.0.20 and Maven 3.9.16, matching the existing Linux baseline.' }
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
function Import-JavaEnvironment([string]$Environment) {
    Import-DataEnv (Join-Path $script:Root ".env.$Environment.local")
    Import-DataEnv (Join-Path $script:Root '.env.private')
    Import-DataEnv (Join-Path $script:Root ".env.$Environment") -Required
    if (($env:SPRING_PROFILES_ACTIVE -and $env:SPRING_PROFILES_ACTIVE -cne $Environment) -or $env:SPRING_PROFILES_INCLUDE) {
        throw 'Conflicting Spring environment.'
    }
}
function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    if ($CheckRegistry) { throw '-CheckRegistry is only supported by frontend installation.' }
    if ($Action -eq 'clean') { Remove-Outputs @('dist', 'target'); return }
    Get-MavenTools
    $jar = 'target/java-service-template.jar'
    switch ($Action) {
        'install' { Invoke-Maven @('-DskipTests', 'test-compile') }
        'verify' { Invoke-Maven @('verify') }
        'build' {
            Invoke-Maven @('-Dmaven.test.skip=true', 'package')
            $dist = Assert-SafePath (Join-Path $script:Root 'dist')
            $null = [IO.Directory]::CreateDirectory($dist)
            foreach ($name in @('app.jar', ".env.$Environment", 'README.md')) { $null = Assert-SafePath (Join-Path $dist $name) }
            [IO.File]::Copy((Join-Path $script:Root $jar), (Join-Path $dist 'app.jar'), $true)
            [IO.File]::Copy((Join-Path $script:Root ".env.$Environment"), (Join-Path $dist ".env.$Environment"), $true)
            [IO.File]::Copy((Join-Path $script:Root 'docs/operations.md'), (Join-Path $dist 'README.md'), $true)
        }
        'start' {
            Import-JavaEnvironment $Environment
            if ($env:SERVICE_ENV -and $env:SERVICE_ENV -cne $Environment) { throw 'Conflicting SERVICE_ENV.' }
            $env:SERVICE_ENV = $Environment
            if ($env:SERVICE_HOST -ne '127.0.0.1') { throw 'Development scripts bind to 127.0.0.1.' }
            if ($env:SERVICE_PORT -notmatch '^[1-9][0-9]{0,4}$' -or [int]$env:SERVICE_PORT -gt 65535) { throw 'Invalid SERVICE_PORT.' }
            if (($env:SERVER_PORT -and $env:SERVER_PORT -ne $env:SERVICE_PORT) -or ($env:SERVER_ADDRESS -and $env:SERVER_ADDRESS -ne $env:SERVICE_HOST)) { throw 'Conflicting Spring listener.' }
            if ($env:SERVICE_LOG_LEVEL -notmatch '^(info|warn|error|debug|trace|off)$') { throw 'Invalid SERVICE_LOG_LEVEL.' }
            Invoke-Maven @('-Dmaven.test.skip=true', 'package')
            Start-OwnedService $script:Java @('-jar', (New-RunJar $jar), "--spring.profiles.active=$Environment") $env:SERVICE_HOST ([int]$env:SERVICE_PORT) '/health' -Environment $Environment
        }
        default { throw 'Unsupported action.' }
    }
}
