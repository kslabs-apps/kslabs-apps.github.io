<#
 Shared Windows self-test guard for every KS app (D61 section 3), extracted from the KS Forge
 fg-checks.ps1: the DEV-path identity check and the "production data untouched" verifier.
 It runs on Windows PowerShell 5.1 (the owner's laptop) and on PowerShell 7. ASCII only, no PowerShell 7 syntax.

   -Mode Identity  -App <name> -Path <path> -DevPath <expected DEV path> -ProductionPath <p1|p2|...> [-ProductName <text>]
       FAILs unless <DevPath> looks like a DEV install (a path part named DEV), <Path> is exactly <DevPath>,
       it exists, it is neither a production folder nor inside one, and an .exe has the product name
       "<App> DEV" (or -ProductName). Nothing is stopped, started or written.
   -Mode Snapshot -ProductionPath <p1|p2|...> -SnapshotFile <file>
       Reads every folder, file and link name of each production folder, with the SHA-256 and size of every file,
       and writes them to <file> (atomic .tmp rename). Nothing in a production folder is written.
   -Mode Verify   -SnapshotFile <file> [-ProductionPath <p1|p2|...>]
       Reads the folders again and FAILs on one changed, added or removed entry.

 Exit codes: 0 = every check passed, 1 = a check failed, 2 = bad arguments.
 An unreadable file or folder (locked without sharing, no access) is a FAIL, never skipped: close the app that
 holds it. Files are opened with read sharing, so an app that is merely running does not block the read, but a
 running app that writes its data changes it and fails Verify (close production apps first).
 Paths may be given as \\?\C:\... (long or raw form): the prefix is removed for every comparison and added back for
 reading, so folders longer than 260 characters are read. Links (reparse points) are recorded, never followed.
 Several paths in one argument are separated by | (never valid in a Windows file name).
#>
param(
    [string]$Mode,
    [string]$App,
    [string]$Path,
    [string]$DevPath,
    [string]$ProductionPath,
    [string]$ProductName,
    [string]$SnapshotFile
)
$ErrorActionPreference = 'Stop'
$script:failed = 0
$script:problems = New-Object System.Collections.Generic.List[string]
$script:IsWin = ([IO.Path]::DirectorySeparatorChar -eq '\')
$script:Sep = [string][IO.Path]::DirectorySeparatorChar
$script:Cmp = [StringComparison]::Ordinal
if ($script:IsWin) { $script:Cmp = [StringComparison]::OrdinalIgnoreCase }
$script:Tab = [string][char]9

function Write-Pass([string]$what) { Write-Host "PASS  $what" }
function Write-Fail([string]$why) { Write-Host "FAIL  $why"; $script:failed++ }
function Stop-Args([string]$why) { Write-Host "ARGS  $why"; exit 2 }

# Removes the \\?\ (and \\.\) prefix: \\?\C:\x -> C:\x and \\?\UNC\srv\share -> \\srv\share.
function ConvertTo-PlainPath([string]$p) {
    if ($p.StartsWith('\\?\UNC\', [StringComparison]::OrdinalIgnoreCase)) { return '\\' + $p.Substring(8) }
    if ($p.StartsWith('\\?\') -or $p.StartsWith('\\.\')) { return $p.Substring(4) }
    return $p
}
# Absolute path without the prefix and without a trailing separator (a root such as C:\ keeps its own).
function Get-FullPath([string]$p) {
    $full = [IO.Path]::GetFullPath((ConvertTo-PlainPath $p))
    $root = [IO.Path]::GetPathRoot($full)
    while ($full.Length -gt $root.Length -and $full.EndsWith($script:Sep)) { $full = $full.Substring(0, $full.Length - 1) }
    return $full
}
# The form used to read files: \\?\ plus the full path on Windows, so a path over 260 characters works.
function ConvertTo-IoPath([string]$full) {
    if (-not $script:IsWin) { return $full }
    if ($full.StartsWith('\\')) { return '\\?\UNC\' + $full.Substring(2) }
    return '\\?\' + $full
}
function Test-SamePath([string]$a, [string]$b) {
    if (-not $a -or -not $b) { return $false }
    return [string]::Equals((Get-FullPath $a), (Get-FullPath $b), $script:Cmp)
}
function Test-InsidePath([string]$child, [string]$parent) {
    $c = Get-FullPath $child
    $p = Get-FullPath $parent
    if ([string]::Equals($c, $p, $script:Cmp)) { return $true }
    $prefix = $p
    if (-not $prefix.EndsWith($script:Sep)) { $prefix = $prefix + $script:Sep }
    return $c.StartsWith($prefix, $script:Cmp)
}
# True when a part of the path is named DEV (KS Forge DEV, ks-forge-dev, app.dev), never the production name.
function Test-DevName([string]$p) {
    $parts = (Get-FullPath $p).Split([char[]]'\/')
    foreach ($part in $parts) {
        if ($part -match '(?i)(^|[ ._-])dev($|[ ._-])') { return $true }
    }
    return $false
}
function Split-List([string]$s) {
    if (-not $s) { return @() }
    $out = @()
    foreach ($item in $s.Split('|')) {
        if ($item.Trim() -ne '') { $out += $item.Trim() }
    }
    return $out
}

# Every folder, file and link below $root: relative path -> "D" | "L" | "F|<size>|<sha256>" | "F|UNREADABLE".
# A folder or file that cannot be read is added to $script:problems (never skipped).
function Get-Entries([string]$root) {
    $rows = @{}
    $io = ConvertTo-IoPath $root
    $skip = $io.Length
    $stack = New-Object System.Collections.Generic.Stack[string]
    $stack.Push($io)
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        while ($stack.Count -gt 0) {
            $dir = $stack.Pop()
            try {
                $infos = (New-Object IO.DirectoryInfo($dir)).GetFileSystemInfos()
            } catch {
                $script:problems.Add("unreadable folder: $(ConvertTo-PlainPath $dir) ($($_.Exception.Message))")
                continue
            }
            foreach ($i in $infos) {
                $rel = $i.FullName.Substring($skip).TrimStart([char[]]'\/')
                $attr = [int]$i.Attributes
                if (($attr -band 0x400) -ne 0) {
                    $rows[$rel] = 'L'
                } elseif (($attr -band 0x10) -ne 0) {
                    $rows[$rel] = 'D'
                    $stack.Push($i.FullName)
                } else {
                    try {
                        $fs = New-Object IO.FileStream($i.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
                        try { $h = [BitConverter]::ToString($sha.ComputeHash($fs)) } finally { $fs.Dispose() }
                        $rows[$rel] = "F|$($i.Length)|$h"
                    } catch {
                        $rows[$rel] = 'F|UNREADABLE'
                        $script:problems.Add("unreadable file: $rel ($($_.Exception.Message))")
                    }
                }
            }
        }
    } finally {
        $sha.Dispose()
    }
    return $rows
}

function Invoke-Identity {
    if (-not $App) { Stop-Args '-App is required' }
    if (-not $Path) { Stop-Args '-Path is required' }
    if (-not $DevPath) { Stop-Args '-DevPath is required' }
    $prods = @(Split-List $ProductionPath)
    if ($prods.Count -eq 0) { Stop-Args '-ProductionPath is required (one or more paths separated by |)' }
    $name = $ProductName
    if (-not $name) { $name = "$App DEV" }

    if (Test-DevName $DevPath) { Write-Pass "DEV only: the expected path has a DEV part ($(Get-FullPath $DevPath))" } else { Write-Fail "DEV only: the expected path $DevPath has no DEV part; a production path is refused" }

    if (Test-SamePath $Path $DevPath) { Write-Pass 'DEV only: the path is exactly the expected DEV path' } else { Write-Fail "DEV only: refused $(ConvertTo-PlainPath $Path), it is not $(ConvertTo-PlainPath $DevPath)" }

    $hit = $false
    foreach ($prod in $prods) {
        if ((Test-InsidePath $Path $prod) -or (Test-InsidePath $DevPath $prod) -or (Test-InsidePath $prod $DevPath)) {
            Write-Fail "DEV only: refused, $(ConvertTo-PlainPath $Path) is, contains or lies inside the production folder $(ConvertTo-PlainPath $prod)"
            $hit = $true
        }
    }
    if (-not $hit) { Write-Pass 'DEV only: the path is not, and is not inside, a production folder' }

    $full = Get-FullPath $Path
    $io = ConvertTo-IoPath $full
    $isFile = [IO.File]::Exists($io)
    if ($isFile -or [IO.Directory]::Exists($io)) { Write-Pass "the DEV path exists: $full" } else { Write-Fail "the DEV path does not exist: $full" }

    if ($isFile -and $full.EndsWith('.exe', [StringComparison]::OrdinalIgnoreCase)) {
        $actual = [string][Diagnostics.FileVersionInfo]::GetVersionInfo($full).ProductName
        if ($actual -ceq $name) { Write-Pass "product name is '$name'" } else { Write-Fail "product name is '$actual', not '$name'" }
    }
}

function Invoke-Snapshot {
    if (-not $SnapshotFile) { Stop-Args '-SnapshotFile is required' }
    $prods = @(Split-List $ProductionPath)
    if ($prods.Count -eq 0) { Stop-Args '-ProductionPath is required (one or more paths separated by |)' }
    $out = New-Object System.Collections.Generic.List[string]
    $out.Add("KS-WIN-SELFTEST-GUARD$($script:Tab)1")
    foreach ($prod in $prods) {
        $full = Get-FullPath $prod
        $io = ConvertTo-IoPath $full
        if ([IO.File]::Exists($io)) { Write-Fail "production path is a file, not a folder: $full"; continue }
        if (-not [IO.Directory]::Exists($io)) {
            $out.Add("ROOT$($script:Tab)absent$($script:Tab)$full")
            Write-Pass "recorded: $full is absent"
            continue
        }
        $script:problems.Clear()
        $rows = Get-Entries $full
        if ($script:problems.Count -gt 0) {
            foreach ($p in $script:problems) { Write-Fail "cannot record $full : $p" }
            continue
        }
        $out.Add("ROOT$($script:Tab)present$($script:Tab)$full")
        foreach ($k in @($rows.Keys | Sort-Object)) { $out.Add("E$($script:Tab)$($rows[$k])$($script:Tab)$k") }
        Write-Pass "recorded: $full ($($rows.Count) entries)"
    }
    if ($script:failed -eq 0) {
        $parent = Split-Path -Parent $SnapshotFile
        if ($parent) { New-Item -ItemType Directory -Force $parent | Out-Null }
        $tmp = "$SnapshotFile.tmp"
        [IO.File]::WriteAllLines($tmp, [string[]]$out.ToArray(), (New-Object Text.UTF8Encoding($false)))
        Move-Item -LiteralPath $tmp -Destination $SnapshotFile -Force
        Write-Pass "snapshot written: $SnapshotFile"
    } else {
        Write-Host 'No snapshot was written, so a later Verify cannot pass by mistake.'
    }
}

function Invoke-Verify {
    if (-not $SnapshotFile) { Stop-Args '-SnapshotFile is required' }
    if (-not [IO.File]::Exists($SnapshotFile)) { Write-Fail "no snapshot file: $SnapshotFile"; return }
    $lines = [IO.File]::ReadAllLines($SnapshotFile, (New-Object Text.UTF8Encoding($false)))
    if ($lines.Count -lt 1 -or $lines[0] -ne "KS-WIN-SELFTEST-GUARD$($script:Tab)1") { Write-Fail "not a snapshot file of this guard: $SnapshotFile"; return }
    $roots = New-Object System.Collections.Generic.List[string]
    $state = @{}
    $base = @{}
    $cur = $null
    for ($n = 1; $n -lt $lines.Count; $n++) {
        if ($lines[$n] -eq '') { continue }
        $parts = $lines[$n].Split([char[]]$script:Tab, 3)
        if ($parts[0] -eq 'ROOT' -and $parts.Count -eq 3) {
            $cur = $parts[2]
            $roots.Add($cur)
            $state[$cur] = $parts[1]
            $base[$cur] = @{}
        } elseif ($parts[0] -eq 'E' -and $parts.Count -eq 3 -and $cur) {
            $base[$cur][$parts[2]] = $parts[1]
        } else {
            Write-Fail "snapshot line $($n + 1) is not understood"
            return
        }
    }
    foreach ($given in @(Split-List $ProductionPath)) {
        $known = $false
        foreach ($r in $roots) { if (Test-SamePath $r $given) { $known = $true } }
        if (-not $known) { Write-Fail "$given is not in the snapshot" }
    }
    foreach ($root in $roots) {
        $io = ConvertTo-IoPath $root
        $now = [IO.Directory]::Exists($io)
        if ($state[$root] -eq 'absent') {
            if ($now) { Write-Fail "production data changed: $root did not exist before and does now (ADDED)" } else { Write-Pass "production data unchanged: $root (absent)" }
            continue
        }
        if (-not $now) { Write-Fail "production data changed: $root existed before and is gone (REMOVED)"; continue }
        $script:problems.Clear()
        $after = Get-Entries $root
        $diff = New-Object System.Collections.Generic.List[string]
        foreach ($k in $base[$root].Keys) {
            if (-not $after.ContainsKey($k)) { $diff.Add("REMOVED   $k") } elseif ($after[$k] -ne $base[$root][$k]) { $diff.Add("CHANGED   $k") }
        }
        foreach ($k in $after.Keys) {
            if (-not $base[$root].ContainsKey($k)) { $diff.Add("ADDED     $k") }
        }
        $bad = $script:problems.Count + $diff.Count
        foreach ($v in $base[$root].Values) { if ($v -eq 'F|UNREADABLE') { $bad++; $diff.Add('UNREADABLE in the snapshot') } }
        if ($bad -eq 0) {
            Write-Pass "production data unchanged: $root ($($after.Count) entries)"
        } else {
            Write-Fail "production data changed: $root ($($diff.Count) differences, $($script:problems.Count) unreadable)"
            $shown = 0
            foreach ($d in $diff) { if ($shown -lt 20) { Write-Host "      $d"; $shown++ } }
            foreach ($p in $script:problems) { Write-Host "      UNREADABLE $p" }
        }
    }
}

try {
    switch ($Mode) {
        'Identity' { Invoke-Identity }
        'Snapshot' { Invoke-Snapshot }
        'Verify' { Invoke-Verify }
        default { Stop-Args 'use -Mode Identity, Snapshot or Verify' }
    }
} catch {
    Write-Fail "the guard stopped early ($($_.Exception.Message))"
}
Write-Host "win-selftest-guard $($Mode): $($script:failed) failed"
if ($script:failed -gt 0) { exit 1 }
exit 0
