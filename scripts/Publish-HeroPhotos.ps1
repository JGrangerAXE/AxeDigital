[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$expectedRemote = "https://github.com/JGrangerAXE/AxeDigital.git"
$expectedBranch = "main"
$repoRoot = (& git -C $PSScriptRoot rev-parse --show-toplevel 2>$null).Trim()
if ($LASTEXITCODE -ne 0 -or -not $repoRoot) { throw "This script is not running inside a Git repository." }
$repoRoot = [System.IO.Path]::GetFullPath($repoRoot)
$expectedRoot = [System.IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
if ($repoRoot -ne $expectedRoot -or (Split-Path -Leaf $repoRoot) -ne "Axe Digital") { throw "Repository identity check failed. Expected the Axe Digital project at '$expectedRoot'; found '$repoRoot'." }

$branch = (& git -C $repoRoot branch --show-current).Trim()
if ($LASTEXITCODE -ne 0 -or $branch -ne $expectedBranch) { throw "Current branch is '$branch'. Publishing is restricted to the verified production branch '$expectedBranch'. No changes were made." }
$remote = (& git -C $repoRoot remote get-url origin 2>$null).Trim()
if ($LASTEXITCODE -ne 0 -or $remote.TrimEnd('/') -ne $expectedRemote) { throw "The origin remote does not match the expected Axe Digital repository. No changes were made." }
$upstream = (& git -C $repoRoot rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>$null).Trim()
if ($LASTEXITCODE -ne 0 -or $upstream -ne "origin/$expectedBranch") { throw "The current branch must track origin/$expectedBranch. No changes were made." }

$mergePaths = @("MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply")
foreach ($state in $mergePaths) {
    $statePath = Join-Path $repoRoot (".git\{0}" -f $state)
    if (Test-Path -LiteralPath $statePath) { throw "Git operation in progress ($state). Resolve it before publishing." }
}
$conflicts = @(& git -C $repoRoot diff --name-only --diff-filter=U)
if ($conflicts.Count -gt 0) { throw "Unresolved Git conflicts exist. Resolve them before publishing: $($conflicts -join ', ')" }

$staged = @(& git -C $repoRoot diff --cached --name-only)
if ($staged.Count -gt 0) { throw "There are already staged changes. Unstage or commit them separately before using this photo-only publisher: $($staged -join ', ')" }

$heroRelative = @("public/media/hero/hero-01.webp", "public/media/hero/hero-02.webp", "public/media/hero/hero-03.webp")
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCommand) { throw "Node.js was not found; install project dependencies before publishing." }
$helper = Join-Path $repoRoot "scripts\hero-image.mjs"
foreach ($relative in $heroRelative) {
    $file = Join-Path $repoRoot $relative
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Required hero image is missing: $relative" }
    $metadata = & $nodeCommand.Source $helper inspect $file | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $metadata.format -ne "webp") { throw "Hero asset is not valid WebP: $relative" }
}

Write-Host "Fetching origin/$expectedBranch to check the production branch..."
& git -C $repoRoot fetch --no-tags origin $expectedBranch
if ($LASTEXITCODE -ne 0) { throw "Could not fetch origin/$expectedBranch. Check connectivity and Git authentication; nothing was committed or pushed." }
$counts = (& git -C $repoRoot rev-list --left-right --count "HEAD...origin/$expectedBranch").Trim() -split '\s+'
if ($counts.Count -ne 2) { throw "Could not compare the local and remote branch safely." }
$ahead = [int]$counts[0]; $behind = [int]$counts[1]
if ($behind -gt 0) { throw "The local branch is behind origin/$expectedBranch by $behind commit(s). Update it through your normal review workflow, then try again." }
if ($ahead -gt 0) { throw "The local branch is ahead of origin/$expectedBranch by $ahead commit(s). The photo publisher will not push existing commits; publish those through the normal workflow." }

$changedHero = @(& git -C $repoRoot status --porcelain -- $heroRelative | ForEach-Object { $_.Substring(3).Trim() })
$changedHero = @($changedHero | Where-Object { $_ })
if ($changedHero.Count -eq 0) { Write-Host "No active hero images have changed. Nothing to publish."; exit 0 }

$allStatus = @(& git -C $repoRoot status --porcelain)
$nonHeroChanges = @($allStatus | Where-Object {
    $path = $_.Substring(3).Trim()
    $indexStatus = $_.Substring(0, 1)
    ($heroRelative -notcontains $path) -or ($indexStatus -ne " " -and $indexStatus -ne "?")
})
if ($nonHeroChanges.Count -gt 0) { throw "Unrelated working-tree changes exist. Commit or set them aside separately before publishing: $($nonHeroChanges -join ', ')" }

Write-Host "These active images will be committed and pushed:"
$changedHero | ForEach-Object { Write-Host "  $_" }
$confirmation = Read-Host "Commit and push these images to origin/$expectedBranch? (Y/N)"
if ($confirmation -notmatch '^(y|yes)$') { Write-Host "Cancelled. No files were staged or committed."; exit 0 }

& git -C $repoRoot add -- $changedHero
if ($LASTEXITCODE -ne 0) { throw "Git could not stage the selected hero image changes." }
$stagedNow = @(& git -C $repoRoot diff --cached --name-only)
$stagedList = (@($stagedNow | Sort-Object) -join "`n")
$expectedStagedList = (@($changedHero | Sort-Object) -join "`n")
if ($stagedList -ne $expectedStagedList) { throw "The staged file list changed unexpectedly. No commit was created; inspect 'git status'." }
& git -C $repoRoot commit -m "Update Axe Build homepage hero photography"
if ($LASTEXITCODE -ne 0) { throw "Git commit failed. Review 'git status'; nothing was pushed." }
& git -C $repoRoot push origin $expectedBranch
if ($LASTEXITCODE -ne 0) { throw "Push failed. The local commit remains available; nothing will be retried automatically. Review Git's error and branch status." }
Write-Host "Hero photographs were pushed successfully. Vercel should start deployment automatically; check the site after deployment succeeds." -ForegroundColor Green
