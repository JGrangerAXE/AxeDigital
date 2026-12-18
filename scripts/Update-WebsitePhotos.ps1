[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$catalogPath = Join-Path $PSScriptRoot "photo-slots.json"
$helper = Join-Path $PSScriptRoot "hero-image.mjs"
$allowedExtensions = @(".jpg", ".jpeg", ".png", ".webp")
$stageRoot = Join-Path $repoRoot ".site-photo-staging"

function Invoke-PhotoTool([string[]]$Arguments) {
    $result = & $script:nodePath $script:helper @Arguments
    if ($LASTEXITCODE -ne 0) { throw ($result -join [Environment]::NewLine) }
    return (($result -join [Environment]::NewLine) | ConvertFrom-Json)
}

if (-not (Test-Path -LiteralPath $catalogPath -PathType Leaf)) { throw "Photo slot catalog is missing: $catalogPath" }
if (-not (Test-Path -LiteralPath $helper -PathType Leaf)) { throw "Image converter is missing: $helper" }
$script:nodePath = (Get-Command node -ErrorAction Stop).Source
$catalog = Get-Content -LiteralPath $catalogPath -Raw | ConvertFrom-Json
$slots = @($catalog.slots | Where-Object { $_.active -and $_.category -ne "hero" })
if ($slots.Count -eq 0) { throw "No active website photo slots are registered." }

Push-Location $repoRoot
try {
    & $script:nodePath -e "require.resolve('sharp')" 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Sharp is missing" }
} catch { throw "The image converter is not installed. From the project folder, run: npm install" }
finally { Pop-Location }

$slotFolders = @($slots | ForEach-Object { Split-Path -Parent (Join-Path $repoRoot $_.path) } | Select-Object -Unique)
$activePaths = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach ($slot in $slots) { [void]$activePaths.Add([System.IO.Path]::GetFullPath((Join-Path $repoRoot $slot.path))) }
$incoming = @(
    foreach ($folder in $slotFolders) {
        if (-not (Test-Path -LiteralPath $folder -PathType Container)) { throw "Approved photo folder is missing: $folder" }
        Get-ChildItem -LiteralPath $folder -File | Where-Object {
            ($allowedExtensions -contains $_.Extension.ToLowerInvariant()) -and (-not $activePaths.Contains([System.IO.Path]::GetFullPath($_.FullName)))
        }
    }
)
$incoming = @($incoming | Sort-Object DirectoryName, Name)
Write-Host ("Incoming photographs found: {0}" -f $incoming.Count)
if ($incoming.Count -eq 0) { Write-Host "Drop approved JPG, JPEG, PNG, or WebP photos into the matching public\media\site\ folder. No files were changed."; exit 0 }

$quit = $false
foreach ($selected in $incoming) {
    if ($quit) { break }
    Write-Host ("`nIncoming: {0}" -f $selected.Name)
    try {
        $details = Invoke-PhotoTool @("inspect", $selected.FullName)
        Write-Host ("Dimensions: {0} x {1} ({2})" -f $details.width, $details.height, $details.format.ToUpperInvariant())
    } catch {
        Write-Warning ("Skipping '{0}': {1}. The source was left untouched." -f $selected.Name, $_.Exception.Message)
        continue
    }

    $incomingFolder = [System.IO.Path]::GetFullPath($selected.DirectoryName).TrimEnd('\','/')
    $folderSlots = @($slots | Where-Object {
        [System.IO.Path]::GetFullPath((Split-Path -Parent (Join-Path $repoRoot $_.path))).TrimEnd('\','/') -eq $incomingFolder
    })
    $availableSlots = @($folderSlots | Where-Object {
        $destination = Join-Path $repoRoot $_.path
        if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) { return $false }
        try { (Invoke-PhotoTool @("inspect", $destination)).format -eq "webp" } catch { return $false }
    })
    if ($availableSlots.Count -eq 0) {
        Write-Warning "No valid active photo slots exist in this folder. The incoming source was left untouched."
        continue
    }

    $recommended = [int]($availableSlots | Measure-Object -Property recommendedMinLongEdge -Maximum).Maximum
    $longEdge = [Math]::Max([int]$details.width, [int]$details.height)
    if ($recommended -gt 0 -and $longEdge -lt $recommended) {
        Write-Warning ("This photo's longest side is {0}px; the recommended minimum for this folder is {1}px. It will not be enlarged." -f $longEdge, $recommended)
        $continueLowResolution = Read-Host "Continue with this resolution? (Y/N)"
        if ($continueLowResolution -notmatch '^(y|yes)$') { Write-Host "Skipped. The incoming photo was left untouched."; continue }
    }

    Write-Host "Choose an existing photo slot in this folder:"
    for ($i = 0; $i -lt $availableSlots.Count; $i++) {
        Write-Host ("  {0}. {1} - used on: {2}" -f ($i + 1), $availableSlots[$i].name, ($availableSlots[$i].pages -join ", "))
    }
    Write-Host "  S. Skip this incoming photo"
    Write-Host "  Q. Stop processing"
    $choice = $null
    do {
        $choice = Read-Host "Enter a slot number, S, or Q"
        $slotNumber = 0
        $validNumber = [int]::TryParse($choice, [ref]$slotNumber) -and $slotNumber -ge 1 -and $slotNumber -le $availableSlots.Count
        if ($choice -match '^(s|skip)$') { break }
        if ($choice -match '^(q|quit)$') { $quit = $true; break }
        if (-not $validNumber) { Write-Host "Choose one of the listed slot numbers, S, or Q." }
    } while (-not $validNumber)
    if ($quit) { Write-Host "Stopped. This and remaining incoming photos were left untouched."; break }
    if ($choice -match '^(s|skip)$') { Write-Host "Skipped. The incoming photo was left untouched."; continue }

    $slot = $availableSlots[$slotNumber - 1]
    $destination = Join-Path $repoRoot $slot.path
    Write-Host "Destination: $($slot.path)"
    Write-Host ("This replaces the photo on: {0}" -f ($slot.pages -join ", "))
    $confirmation = Read-Host "Replace this shared photo slot with '$($selected.Name)'? (Y/N)"
    if ($confirmation -notmatch '^(y|yes)$') { Write-Host "Cancelled. The incoming photo was left untouched."; continue }

    $workFolder = Join-Path $stageRoot "working"
    New-Item -ItemType Directory -Path $workFolder -Force | Out-Null
    $tempOutput = Join-Path $workFolder (([guid]::NewGuid().ToString("N")) + ".webp")
    $backupFolder = Join-Path $stageRoot ("processed-{0}-{1}" -f (Get-Date -Format "yyyyMMdd-HHmmss-fff"), ([guid]::NewGuid().ToString("N")))
    try {
        $converted = Invoke-PhotoTool @("convert", $selected.FullName, $tempOutput)
        $verified = Invoke-PhotoTool @("inspect", $tempOutput)
        if ($converted.output.format -ne "webp" -or $verified.format -ne "webp" -or $verified.hasExif -or $verified.hasIccProfile -or $verified.hasIptc -or $verified.hasXmp -or $converted.output.width -lt 1 -or $converted.output.height -lt 1) {
            throw "Converted output failed WebP, dimension, or metadata validation."
        }
        New-Item -ItemType Directory -Path $backupFolder -Force | Out-Null
        if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) { throw "The selected active slot disappeared before replacement: $($slot.path)" }
        [System.IO.File]::Replace($tempOutput, $destination, (Join-Path $backupFolder (Split-Path -Leaf $destination)))
        $tempOutput = $null
        try { Move-Item -LiteralPath $selected.FullName -Destination (Join-Path $backupFolder $selected.Name) -ErrorAction Stop }
        catch { Write-Warning "The new photo is installed, but the incoming original could not be moved. It remains at: $($selected.FullName)" }
        $size = (Get-Item -LiteralPath $destination).Length
        Write-Host ("Replaced {0} with {1} x {2}px WebP ({3:N0} KB)." -f $slot.path, $converted.output.width, $converted.output.height, ($size / 1KB)) -ForegroundColor Green
        Write-Host ("Previous photo and processed source are backed up outside public/ at: {0}" -f $backupFolder)
        Write-Host "Preview locally with .\start-dev.ps1, then open http://localhost:3000."
    } catch {
        Write-Warning ("Could not replace '{0}': {1}. The incoming source and active slot were preserved unless the atomic replacement had already completed." -f $selected.Name, $_.Exception.Message)
    } finally {
        if ($tempOutput -and (Test-Path -LiteralPath $tempOutput)) { Remove-Item -LiteralPath $tempOutput -Force -ErrorAction SilentlyContinue }
    }
}
