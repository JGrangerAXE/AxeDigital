[CmdletBinding()]
param(
    [ValidateSet("All", "Hero")]
    [string]$Scope = "All",
    [string]$CommitMessage = "Update Axe Digital website photography"
)

$ErrorActionPreference = "Stop"
$expectedBranch = "main"
$repoRoot = (& git -C $PSScriptRoot rev-parse --show-toplevel 2>$null).Trim()
if ($LASTEXITCODE -ne 0 -or -not $repoRoot) { throw "This script is not running inside a Git repository." }
$repoRoot = [System.IO.Path]::GetFullPath($repoRoot)
. (Join-Path $PSScriptRoot "photo-publisher-git.ps1")
Assert-PhotoPublisherRepository $repoRoot

$catalogPath = Join-Path $PSScriptRoot "photo-slots.json"
if (-not (Test-Path -LiteralPath $catalogPath -PathType Leaf)) { throw "Photo slot catalog is missing: $catalogPath" }
$catalog = Get-Content -LiteralPath $catalogPath -Raw | ConvertFrom-Json
$slots = @($catalog.slots | Where-Object { $_.active -and ($Scope -eq "All" -or $_.category -eq "hero") })
if ($slots.Count -eq 0) { throw "No active photo slots are registered for scope '$Scope'." }
$node = (Get-Command node -ErrorAction Stop).Source
$helper = Join-Path $PSScriptRoot "hero-image.mjs"
$allowedPaths = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach ($slot in $slots) {
    $relative = [string]$slot.path
    if (-not (Test-PhotoPublisherSlotPath $relative)) { throw "Unsafe path in photo slot catalog: $relative" }
    [void]$allowedPaths.Add($relative.Replace('/', '\'))
    $file = Join-Path $repoRoot $relative
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Required active photo is missing: $relative" }
    $metadata = & $node $helper inspect $file | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $metadata.format -ne "webp" -or $metadata.width -lt 1 -or $metadata.height -lt 1 -or $metadata.hasExif -or $metadata.hasIccProfile -or $metadata.hasIptc -or $metadata.hasXmp) { throw "Active image is not a clean, valid WebP: $relative" }
}

Write-Host "Fetching origin/$expectedBranch to verify the production branch..."
& git -C $repoRoot fetch --no-tags origin $expectedBranch
if ($LASTEXITCODE -ne 0) { throw "Could not fetch origin/$expectedBranch. Check connectivity and Git authentication; nothing was committed or pushed." }
$counts = (& git -C $repoRoot rev-list --left-right --count "HEAD...origin/$expectedBranch").Trim() -split '\s+'
if ($counts.Count -ne 2) { throw "Could not compare the local and remote branch safely." }
if ([int]$counts[0] -ne 0 -or [int]$counts[1] -ne 0) { throw "Local and remote main differ (ahead $($counts[0]), behind $($counts[1])). Update through the normal review workflow; this script will not reconcile branches." }

$changes = @(Get-PhotoPublisherChanges $repoRoot $allowedPaths)
$changes = @($changes | Sort-Object -Unique)
if ($changes.Count -eq 0) { Write-Host "No active website photo changes were found. Nothing to publish."; exit 0 }

Write-Host "These active photo files will be published:"
$changes | ForEach-Object { Write-Host "  $_" }
$confirmation = Read-Host "Commit and push these photos to origin/$expectedBranch? (Y/N)"
if ($confirmation -notmatch '^(y|yes)$') { Write-Host "Cancelled. No files were staged or committed."; exit 0 }

& git -C $repoRoot add -- $changes
if ($LASTEXITCODE -ne 0) { throw "Git could not stage the selected active photo files." }
$stagedNow = @(& git -C $repoRoot diff --cached --name-only | Sort-Object)
$expectedStaged = @($changes | Sort-Object)
if ((@($stagedNow) -join "`n") -ne (@($expectedStaged) -join "`n")) { throw "The staged file list changed unexpectedly. No commit was created; inspect Git status." }
& git -C $repoRoot commit -m $CommitMessage
if ($LASTEXITCODE -ne 0) { throw "Git commit failed. Review Git status; nothing was pushed." }
& git -C $repoRoot push origin $expectedBranch
if ($LASTEXITCODE -ne 0) { throw "Push failed. The local commit remains available; no retry or history rewrite will be attempted." }
Write-Host "Website photographs were pushed successfully. Check the website after the automatic deployment completes." -ForegroundColor Green
