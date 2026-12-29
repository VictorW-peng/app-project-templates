function Get-MavenInputs {
    # Compare the exact public inputs used by this installation. Keep Windows state separate from Linux.
    $lines = foreach ($name in @('pom.xml','app-common/pom.xml','app-core/pom.xml','app-system/pom.xml',
                                 'app-business/pom.xml','app-server/pom.xml','.mvn/maven-settings.xml')) {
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
function Import-JavaEnvironment([string]$Environment) {
    $schema = Get-Content -LiteralPath 'startup.json' -Encoding UTF8 -Raw | ConvertFrom-Json
    $file = if ($null -ne $env:APP_ENV_FILE) { $env:APP_ENV_FILE } else { ".env.$Environment" }
    $private = @{}
    if ($null -ne $env:APP_ENV_FILE -or (Test-Path -LiteralPath $file)) {
        $path = Get-Item -Force -LiteralPath $file -ErrorAction Stop
        if ($path.PSIsContainer -or $path.LinkType) { throw 'Invalid APP_ENV_FILE.' }
        $data = [Text.UTF8Encoding]::new($false,$true).GetString([IO.File]::ReadAllBytes($path.FullName)).Replace("`r`n","`n")
        if ($data.Contains("`r") -or $data.Contains([char]0) -or $data.StartsWith([string][char]0xfeff,[StringComparison]::Ordinal)) { throw 'Invalid file encoding.' }
        foreach ($line in $data.Split("`n")) {
            if ($line -cmatch '^[ \t]*(#|$)') { continue }
            if ($line -cnotmatch '^[ \t]*([A-Z][A-Z0-9_]*)[ \t]*=(.*)$') { throw 'Invalid assignment.' }
            $key = $Matches[1]
            $value = $Matches[2].Trim(" `t".ToCharArray())
            if ($private.ContainsKey($key) -or $key -in @('APP_ENV','APP_ENV_FILE','FIRST_ADMIN_FILE','FIRST_ADMIN_PASSWORD','DATABASE_URL','DATABASE_MIGRATION_CREDENTIAL_FILE')) { throw 'Reserved or duplicate input.' }
            if ($value.StartsWith("'") -or $value.StartsWith('"')) {
                if ($value.Length -lt 2 -or $value[0] -ne $value[-1]) { throw 'Unmatched quote.' }
                $value = $value.Substring(1,$value.Length-2)
            }
            $private[$key] = $value
        }
    }
    foreach ($item in @($schema.inputs) + @($schema.business_inputs)) {
        $key = $item.key
        if ($key -eq 'FIRST_ADMIN_FILE') { continue }
        $value = [Environment]::GetEnvironmentVariable($key, 'Process')
        if ($null -eq $value) {
            if ($private.ContainsKey($key)) { $value = $private[$key] }
            elseif ($null -ne $item.defaults.PSObject.Properties[$Environment]) { $value = $item.defaults.$Environment }
        }
        if ($null -ne $value) {
            if (!$item.empty_allowed -and !$value.Length) { throw "Empty $key." }
            [Environment]::SetEnvironmentVariable($key, $value, 'Process')
        }
    }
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
function Assert-BackendConfiguration([string]$Environment, [switch]$ReadOnly) {
    Import-JavaEnvironment $Environment
    if ($env:APP_ENV -cne $Environment) { throw 'Conflicting APP_ENV.' }
    if ($env:PROJECT_ID -cnotmatch '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' -or !$env:DATABASE_TARGET_FILE) { throw 'Missing project or target file.' }
    if (-not $env:SERVER_HOST) { $env:SERVER_HOST = '127.0.0.1' }
    if ($env:SERVER_HOST -notin @('127.0.0.1','0.0.0.0')) { throw 'Invalid SERVER_HOST.' }
    if ($env:SERVER_PORT -notmatch '^[1-9][0-9]{0,4}$' -or [int]$env:SERVER_PORT -gt 65535) { throw 'Invalid SERVER_PORT.' }
    foreach ($key in @('DATABASE_HOST','DATABASE_NAME','DATABASE_PORT', 'DATABASE_USERNAME', 'DATABASE_PASSWORD', 'TOKEN_SECRET', 'AUTH_WEB_ORIGINS')) { Assert-Setting $key }
    if ($env:DATABASE_TYPE -cne 'postgresql' -or $env:DATABASE_HOST -cnotmatch '^[a-zA-Z0-9._:-]+$' -or $env:DATABASE_NAME -cnotmatch '^[a-zA-Z0-9_-]+$' -or $env:DATABASE_PORT -notmatch '^[1-9][0-9]{0,4}$' -or [int]$env:DATABASE_PORT -gt 65535) { throw 'Invalid PostgreSQL connection.' }
    if ($env:DATABASE_SSL_MODE -cnotin @('disable','prefer','require','verify-ca','verify-full')) { throw 'Invalid DATABASE_SSL_MODE.' }
    if ($env:DATABASE_SSL_MODE -like 'verify-*') {
        Assert-Setting DATABASE_SSL_ROOT_CERT
        if (-not (Test-Path -LiteralPath $env:DATABASE_SSL_ROOT_CERT -PathType Leaf)) { throw 'Invalid DATABASE_SSL_ROOT_CERT.' }
    }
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
    Assert-Setting PROJECT_ID
    if ($null -ne $env:DATABASE_MIGRATION_MODE -and $env:DATABASE_MIGRATION_MODE -cnotin @('auto','validate','disabled')) { throw 'Invalid DATABASE_MIGRATION_MODE.' }
    if ($env:AGENT_BRIDGE_ENABLED -eq 'true') {
        Assert-Setting AGENT_BRIDGE_APP_ID
        Assert-Setting AGENT_BRIDGE_TOKEN
    } elseif ($env:AGENT_BRIDGE_ENABLED -ne 'false') { throw 'Invalid AGENT_BRIDGE_ENABLED.' }
    if ($env:XJ_ENTRY_ENABLED -eq 'true') {
        if ($env:AUTH_LOGIN_MODE -ne 'xinjing') { throw 'Invalid AUTH_LOGIN_MODE.' }
        foreach ($key in @('XJ_PUBLIC_KEY_FILE','XJ_KID','XJ_AUDIENCE','XJ_RESOURCE_CODE')) { Assert-Setting $key }
        if (-not (Test-Path -LiteralPath $env:XJ_PUBLIC_KEY_FILE -PathType Leaf)) { throw 'Invalid XJ_PUBLIC_KEY_FILE.' }
        if ($env:XJ_FIRST_VISIT -cnotin @('pending','prelinked','base_role')) { throw 'Invalid XJ_FIRST_VISIT.' }
        if ($env:XJ_FIRST_VISIT -eq 'base_role') { Assert-Setting XJ_BASE_ROLE_KEY }
    } elseif ($env:XJ_ENTRY_ENABLED -ne 'false') { throw 'Invalid XJ_ENTRY_ENABLED.' }
    if ($ReadOnly) { return }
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
        Remove-Outputs @('app-server/target', 'app-core/target', 'app-common/target', 'app-system/target', 'app-business/target')
        return
    }
    if ($Action -in @('prepare','build','start')) { Assert-MavenInstalled }
    Get-MavenTools
    $jar = 'app-server/target/java-backend-template.jar'
    switch ($Action) {
        { $_ -in @('prepare','admin-init','db-inspect','db-prepare','db-migrate','db-validate') } {
            if ($env:APP_ENV -cne $Environment) { throw 'Conflicting APP_ENV.' }
            if ($Action -eq 'prepare') { Invoke-Maven @('-Dmaven.test.skip=true', 'package') }
            if (-not (Test-Path -LiteralPath $jar)) { throw 'Build the application JAR first.' }
            & $script:Java -jar $jar "--startup-action=$Action"
            if ($LASTEXITCODE) { throw 'Database action failed.' }
        }
        'check' {
            Assert-MavenInstalled
            Assert-BackendConfiguration $Environment -ReadOnly
            Write-Output 'Configuration and toolchain checked. Database and external resources not contacted.'
        }
        'install' {
            $inputs = Get-MavenInputs
            Save-MavenInputs 'installing'
            Invoke-Maven @('--update-snapshots', 'dependency:go-offline')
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
        'build' {
            Invoke-Maven @('-Dmaven.test.skip=true', 'package')
            if (-not (Test-Path -LiteralPath (Join-Path $script:Root $jar) -PathType Leaf)) { throw 'Expected backend JAR is missing.' }
        }
        'start' {
            Remove-Item Env:FIRST_ADMIN_FILE -ErrorAction SilentlyContinue
            Invoke-Maven @('-Dmaven.test.skip=true', 'package')
            Assert-BackendConfiguration $Environment
            Start-OwnedService $script:Java @('-jar', (New-RunJar $jar)) $env:SERVER_HOST ([int]$env:SERVER_PORT) '/api/actuator/health/readiness' -Environment $Environment
        }
        default { throw 'Unsupported action.' }
    }
}
