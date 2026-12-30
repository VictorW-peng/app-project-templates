# Each template ships independently. Only Maven's production inputs belong in the build key.
function Get-JarFileKey([string]$Path, $Hasher) {
    $stream = [IO.File]::OpenRead($Path)
    try { return [Convert]::ToBase64String($Hasher.ComputeHash($stream)) }
    finally { $stream.Dispose() }
}

function Get-JarInputKey($Hasher) {
    $files = [Collections.Generic.List[string]]::new()
    $dirs = [Collections.Generic.Stack[IO.DirectoryInfo]]::new()
    $files.Add((Assert-SafePath (Join-Path $script:Root 'pom.xml')))
    $dirs.Push((Assert-SafePath (Join-Path $script:Root '.mvn')))
    foreach ($module in $script:JarModules) {
        $rootDir = Join-Path $script:Root $module
        if ($module -ne '.') { $files.Add((Assert-SafePath (Join-Path $rootDir 'pom.xml'))) }
        $main = Assert-SafePath (Join-Path $rootDir 'src/main')
        if ([IO.Directory]::Exists($main)) { $dirs.Push($main) }
    }
    while ($dirs.Count) {
        foreach ($item in $dirs.Pop().GetFileSystemInfos()) {
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing linked Maven input.' }
            if ($item -is [IO.DirectoryInfo]) { $dirs.Push($item) }
            else { $files.Add($item.FullName) }
        }
    }
    $files.Sort([StringComparer]::Ordinal)
    $lines = @($script:MavenVersion, $env:MAVEN_ARGS, $env:MAVEN_OPTS,
               $env:JAVA_TOOL_OPTIONS, $env:JDK_JAVA_OPTIONS, $env:_JAVA_OPTIONS) + @(
        foreach ($file in $files) {
            $file.Substring($script:Root.Length) + ':' + (Get-JarFileKey $file $Hasher)
        }
    )
    return [Convert]::ToBase64String($Hasher.ComputeHash($script:Utf8.GetBytes(($lines -join "`0"))))
}

function Invoke-JarPackage([string]$Jar, [switch]$Reuse) {
    $path = Assert-SafePath (Join-Path $script:Root $Jar)
    $receipt = Assert-SafePath (Join-Path $script:Runtime 'jar-build')
    $state = Get-Item -LiteralPath $receipt -Force -ErrorAction SilentlyContinue
    if ($state -and ($state.LinkType -or $state.PSIsContainer)) { throw 'Refusing linked JAR state.' }
    $hasher = [Security.Cryptography.SHA256]::Create()
    try {
        $key = Get-JarInputKey $hasher
        if ($Reuse -and $state -and [IO.File]::Exists($path) -and
            [IO.File]::ReadAllText($receipt) -ceq "$key $(Get-JarFileKey $path $hasher)") {
            Write-Host 'Reusing unchanged application JAR.'
            return
        }

        # Invalidate before packaging. A failed build must never bless partial output.
        [IO.File]::Delete($receipt)
        # Maven can leave deleted resources in classes. Preserve the running JVM's run-*.jar.
        Remove-CheckedOutputs @($script:JarModules | ForEach-Object { "$_/target/classes" })
        if ([IO.File]::Exists($path)) { [IO.File]::Delete($path) }
        Invoke-Maven @('-Dmaven.test.skip=true', '-Dmaven.jar.forceCreation=true', 'package')
        if (-not [IO.File]::Exists($path) -or [IO.FileInfo]::new($path).Length -eq 0) { throw 'Expected Spring Boot JAR is missing.' }
        if ($key -cne (Get-JarInputKey $hasher)) { throw 'Build inputs changed during packaging. Retry.' }
        $record = $script:Utf8.GetBytes("$key $(Get-JarFileKey $path $hasher)")
        $writer = [IO.File]::Open($receipt, 'CreateNew', 'Write', 'None')
        try { $writer.Write($record, 0, $record.Length) }
        finally { $writer.Dispose() }
    } finally { $hasher.Dispose() }
}
