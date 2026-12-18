# Shared read-only Git guards for the website and hero photo publishers.
function Test-PhotoPublisherSlotPath([string]$Path) {
    return $Path -cmatch '^public/media/(hero|site)(/[a-z0-9-]+)*/[a-z0-9-]+[.]webp$'
}

function Assert-PhotoPublisherRepository([string]$RepoRoot) {
    $expectedRemote = "https://github.com/JGrangerAXE/AxeDigital.git"
    if ((Split-Path -Leaf $RepoRoot) -ne "Axe Digital") { throw "Repository identity check failed." }
    $branch = (& git -C $RepoRoot branch --show-current).Trim()
    if ($LASTEXITCODE -ne 0 -or $branch -ne "main") { throw "Publishing is restricted to main." }
    $remote = (& git -C $RepoRoot remote get-url origin 2>$null).Trim()
    if ($LASTEXITCODE -ne 0 -or $remote.TrimEnd('/') -ne $expectedRemote) { throw "Unexpected origin remote." }
    $upstream = (& git -C $RepoRoot rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>$null).Trim()
    if ($LASTEXITCODE -ne 0 -or $upstream -ne "origin/main") { throw "main must track origin/main." }
    foreach ($state in @("MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply")) {
        if (Test-Path -LiteralPath (Join-Path $RepoRoot (".git\{0}" -f $state))) { throw "Git operation in progress ($state)." }
    }
    if (@(& git -C $RepoRoot diff --name-only --diff-filter=U).Count -gt 0) { throw "Unresolved Git conflicts exist." }
    if (@(& git -C $RepoRoot diff --cached --name-only).Count -gt 0) { throw "There are already staged changes. Review them before publishing." }
}

function Test-PhotoPublisherGeneratedDrift([string]$RepoRoot) {
    # Compare complete bytes against HEAD with exactly the one Next.js import changed.
    # Accept Git's normal LF/CRLF checkout variants. Never write or restore the file.
    $info = [System.Diagnostics.ProcessStartInfo]::new()
    $info.FileName = "git"
    $info.Arguments = "cat-file blob HEAD:next-env.d.ts"
    $info.WorkingDirectory = $RepoRoot
    $info.UseShellExecute = $false
    $info.RedirectStandardOutput = $true
    $process = [System.Diagnostics.Process]::Start($info)
    $buffer = [System.IO.MemoryStream]::new()
    try {
        $process.StandardOutput.BaseStream.CopyTo($buffer)
        $process.WaitForExit()
        if ($process.ExitCode -ne 0) { return $false }
        $encoding = [System.Text.UTF8Encoding]::new($false, $true)
        $head = $encoding.GetString($buffer.ToArray())
        $original = 'import "./.next/types/routes.d.ts";'
        $generated = 'import "./.next/dev/types/routes.d.ts";'
        if ([regex]::Matches($head, [regex]::Escape($original)).Count -ne 1) { return $false }
        if (@(& git -C $RepoRoot diff --summary -- next-env.d.ts).Count -gt 0) { return $false }
        $expected = $head.Replace($original, $generated)
        $actual = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes((Join-Path $RepoRoot "next-env.d.ts")))
        if ($actual -ceq [Convert]::ToBase64String($encoding.GetBytes($expected))) { return $true }
        $crlf = $expected.Replace("`r`n", "`n").Replace("`n", "`r`n")
        return $actual -ceq [Convert]::ToBase64String($encoding.GetBytes($crlf))
    } finally {
        $buffer.Dispose()
        $process.Dispose()
    }
}

function Get-PhotoPublisherChanges([string]$RepoRoot, $AllowedPaths) {
    $status = @(& git -C $RepoRoot status --porcelain=v1 --untracked-files=all)
    if ($LASTEXITCODE -ne 0) { throw "Could not inspect Git status." }
    foreach ($line in $status) {
        if ($line.Length -lt 4) { throw "Unexpected Git status." }
        $path = $line.Substring(3).Trim().Replace('/', '\')
        if ($line -ceq " M next-env.d.ts" -and (Test-PhotoPublisherGeneratedDrift $RepoRoot)) {
            Write-Host "Leaving the verified Next.js development type reference unstaged."
            continue
        }
        if (-not $AllowedPaths.Contains($path)) { throw "Unrelated working-tree change exists: $path. This photo publisher will not include it." }
        if ($line.Substring(0, 2) -ne " M") { throw "Active photo has an unexpected staged or conflict state: $path." }
        $path.Replace('\', '/')
    }
}
