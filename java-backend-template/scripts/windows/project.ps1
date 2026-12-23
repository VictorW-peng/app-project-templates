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
function Assert-Setting([string]$Name) {
    $value = [Environment]::GetEnvironmentVariable($Name, 'Process')
    if ([string]::IsNullOrWhiteSpace($value) -or $value -match 'REPLACE_WITH_|placeholder|^local-development-only-') {
        throw "Supply $Name at runtime."
    }
}
function Assert-BackendConfiguration([string]$Environment) {
    Import-JavaEnvironment $Environment
    if ($env:APP_ENV -cne $Environment) { throw 'Conflicting APP_ENV.' }
    if (-not $env:SERVER_ADDRESS) { $env:SERVER_ADDRESS = '127.0.0.1' }
    if ($env:SERVER_ADDRESS -ne '127.0.0.1') { throw 'Development scripts bind to 127.0.0.1.' }
    if ($env:SERVER_PORT -notmatch '^[1-9][0-9]{0,4}$' -or [int]$env:SERVER_PORT -gt 65535) { throw 'Invalid SERVER_PORT.' }
    foreach ($key in @('DATABASE_URL', 'DATABASE_USERNAME', 'DATABASE_PASSWORD', 'TOKEN_SECRET')) { Assert-Setting $key }
    if ($env:DATABASE_URL -notlike 'jdbc:postgresql://*') { throw 'A PostgreSQL JDBC URL is required.' }
    if ($env:CACHE_TYPE -eq 'redis') {
        Assert-Setting REDIS_HOST
        Assert-Setting REDIS_PASSWORD
        if ($env:REDIS_PORT -notmatch '^[1-9][0-9]{0,4}$' -or [int]$env:REDIS_PORT -gt 65535) { throw 'Invalid REDIS_PORT.' }
    } elseif ($env:CACHE_TYPE -ne 'database') { throw 'Invalid CACHE_TYPE.' }
    if ($env:ORACLE_ENABLED -eq 'true') {
        foreach ($key in @('ORACLE_DATABASE_URL', 'ORACLE_DATABASE_USERNAME', 'ORACLE_DATABASE_PASSWORD')) { Assert-Setting $key }
    } elseif ($env:ORACLE_ENABLED -ne 'false') { throw 'Invalid ORACLE_ENABLED.' }
    if ($env:PYTHON_SERVICE_ENABLED -eq 'true') {
        Assert-Setting PYTHON_SERVICE_BASE_URL
        Assert-Setting PYTHON_SERVICE_INTERNAL_TOKEN
    } elseif ($env:PYTHON_SERVICE_ENABLED -ne 'false') { throw 'Invalid PYTHON_SERVICE_ENABLED.' }
    if (-not $env:APP_UPLOAD_DIR) { $env:APP_UPLOAD_DIR = './.runtime/uploads' }
    $directory = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($env:APP_UPLOAD_DIR)
    $null = [IO.Directory]::CreateDirectory($directory)
    $probe = Join-Path $directory ([IO.Path]::GetRandomFileName())
    $handle = [IO.FileStream]::new($probe, 'CreateNew', 'Write', 'None', 4096, 'DeleteOnClose')
    $handle.Dispose()
}

function Invoke-ProjectAction([string]$Action, [string]$Environment, [string]$Mode, [switch]$CheckRegistry) {
    if ($CheckRegistry) { throw '-CheckRegistry is only supported by frontend installation.' }
    if ($Action -eq 'clean') {
        Remove-Outputs @('platform-server/target', 'platform-core/target', 'platform-common/target', 'platform-system/target', 'platform-business/target')
        return
    }
    Get-MavenTools
    $jar = 'platform-server/target/java-backend-template.jar'
    switch ($Action) {
        'install' { Invoke-Maven @('--update-snapshots', 'dependency:go-offline') }
        'verify' {
            foreach ($path in @('platform-system/src/main/resources/mapper', 'platform-core/src/main/resources/cache', 'platform-business/src/main/resources/mapper')) {
                $files = @(Get-ChildItem -LiteralPath (Join-Path $script:Root $path) -File -Recurse -Filter '*.xml')
                if ($files -and ($files | Select-String -Pattern '(?i)sysdate\s*\(|ifnull\s*\(|find_in_set\s*\(|date_format\s*\(|insert\s+ignore|`[^`]+`' -List | Select-Object -First 1)) { throw 'MySQL-specific SQL remains in a PostgreSQL/Oracle mapper.' }
            }
            Invoke-Maven @('verify')
        }
        'build' {
            Invoke-Maven @('-Dmaven.test.skip=true', 'package')
            if (-not (Test-Path -LiteralPath (Join-Path $script:Root $jar) -PathType Leaf)) { throw 'Expected backend JAR is missing.' }
        }
        'start' {
            Assert-BackendConfiguration $Environment
            Invoke-Maven @('-Dmaven.test.skip=true', 'package')
            Start-OwnedService $script:Java @('-jar', (New-RunJar $jar), "--spring.profiles.active=$Environment") $env:SERVER_ADDRESS ([int]$env:SERVER_PORT) '/api/actuator/health/readiness' -Environment $Environment
        }
        default { throw 'Unsupported action.' }
    }
}
