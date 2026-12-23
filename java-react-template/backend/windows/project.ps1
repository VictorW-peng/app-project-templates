$script:JavaKind = 'web'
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
function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    if ($CheckRegistry) { throw '-CheckRegistry is only supported by frontend installation.' }
    if ($Action -eq 'clean') {
        $names = @('dist', 'target')
        if ($script:JavaKind -eq 'web') { $names = @(Get-ChildItem -LiteralPath $script:Root -Directory -Filter 'platform-*' | ForEach-Object { $_.Name + '/target' }) }
        Remove-Outputs $names; Write-Output 'Java build outputs cleaned; configuration and runtime retained.'; return
    }
    Get-MavenTools
    switch ($Action) {
        'toolchain' { Write-Output 'JDK 17.0.20 and Maven 3.9.16 verified.' }
        'install' {
            if ($script:JavaKind -eq 'web') { Invoke-Maven @('--update-snapshots', 'dependency:go-offline') }
            else { Invoke-Maven @('-DskipTests', 'test-compile') }
        }
        'verify' {
            if ($script:JavaKind -eq 'web') {
                $paths = @('platform-system/src/main/resources/mapper', 'platform-core/src/main/resources/cache', 'platform-business/src/main/resources/mapper')
                foreach ($path in $paths) {
                    $files = @(Get-ChildItem -LiteralPath (Join-Path $script:Root $path) -File -Recurse -ErrorAction SilentlyContinue)
                    if ($files -and ($files | Select-String -Pattern '(?i)sysdate\s*\(|ifnull\s*\(|find_in_set\s*\(|date_format\s*\(|insert\s+ignore|`[^`]+`' -Quiet)) { throw 'MySQL-specific SQL remains in a PostgreSQL/Oracle mapper.' }
                }
            }
            Invoke-Maven @('verify')
        }
        'build' {
            Invoke-Maven @('-Dmaven.test.skip=true', 'package')
            if ($script:JavaKind -eq 'service') {
                $null = Assert-SafePath (Join-Path $script:Root 'dist'); $null = [IO.Directory]::CreateDirectory((Join-Path $script:Root 'dist'))
                foreach ($name in @('app.jar', ".env.$Environment", 'README.md', 'SHA256SUMS')) { $null = Assert-SafePath (Join-Path $script:Root "dist/$name") }
                Copy-Item -LiteralPath (Join-Path $script:Root 'target/java-service-template.jar') -Destination (Join-Path $script:Root 'dist/app.jar') -Force
                Copy-Item -LiteralPath (Join-Path $script:Root ".env.$Environment") -Destination (Join-Path $script:Root "dist/.env.$Environment") -Force
                Copy-Item -LiteralPath (Join-Path $script:Root 'docs/operations.md') -Destination (Join-Path $script:Root 'dist/README.md') -Force
                Write-Manifest (Join-Path $script:Root 'dist') 'SHA256SUMS'
            } elseif (-not (Test-Path -LiteralPath (Join-Path $script:Root 'platform-server/target/java-react-template-backend.jar'))) { throw 'Expected backend JAR is missing.' }
        }
        'start' {
            Import-DataEnv (Join-Path $script:Root ".env.$Environment.local")
            $env:APP_ENV = $Environment
            Import-DataEnv (Join-Path $script:Root ".env.$Environment") -Required:($script:JavaKind -eq 'web')
            if ($script:JavaKind -eq 'web') {
                $port = 8080; if ($env:SERVER_PORT) { $port = [int]$env:SERVER_PORT }
                Start-OwnedService $script:Java ($script:MavenPrefix + $script:MavenArgs + @('-pl', 'platform-server', '-am', 'spring-boot:run')) '127.0.0.1' $port '/api/actuator/health/liveness' -Environment $Environment
            } else {
                $env:SERVICE_ENV = $Environment
                if (-not $env:SERVICE_HOST) { $env:SERVICE_HOST = '127.0.0.1' }
                if ($env:SERVICE_HOST -ne '127.0.0.1') { throw 'Standalone development scripts bind to 127.0.0.1.' }
                $port = 18084; if ($env:SERVICE_PORT) { $port = [int]$env:SERVICE_PORT }
                Invoke-Maven @('-Dmaven.test.skip=true', 'package')
                Start-OwnedService $script:Java @('-jar', (Join-Path $script:Root 'target/java-service-template.jar')) '127.0.0.1' $port '/health' -Environment $Environment
            }
        }
        default { throw 'Unsupported action.' }
    }
}
