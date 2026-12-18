[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$heroFolder = Join-Path $repoRoot "public\media\hero"
$helper = Join-Path $PSScriptRoot "hero-image.mjs"
$catalogPath = Join-Path $PSScriptRoot "photo-slots.json"
$allowedExtensions = @(".jpg", ".jpeg", ".png", ".webp")

if (-not (Test-Path -LiteralPath $catalogPath -PathType Leaf)) { throw "Photo slot catalog is missing: $catalogPath" }
$catalog = Get-Content -LiteralPath $catalogPath -Raw | ConvertFrom-Json
$heroSlots = @($catalog.slots | Where-Object { $_.active -and $_.category -eq "hero" })
if ($heroSlots.Count -ne 3) { throw "The photo slot catalog must define exactly three active hero slots." }
$activeNames = @($heroSlots | ForEach-Object { Split-Path -Leaf $_.path })

function Get-NodePath {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCommand) { throw "Node.js was not found. Install Node.js, then run npm install in the project folder." }
    return $nodeCommand.Source
}

function Invoke-ImageTool([string[]]$Arguments) {
    $result = & $script:nodePath $script:helper @Arguments
    if ($LASTEXITCODE -ne 0) { throw ($result -join [Environment]::NewLine) }
    return (($result -join [Environment]::NewLine) | ConvertFrom-Json)
}

if (-not (Test-Path -LiteralPath $heroFolder -PathType Container)) { throw "Hero photo folder is missing: $heroFolder" }
if (-not (Test-Path -LiteralPath $helper -PathType Leaf)) { throw "Image helper is missing: $helper" }
$script:nodePath = Get-NodePath
Push-Location $repoRoot
try {
    & $script:nodePath -e "require.resolve('sharp')" 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Sharp is missing" }
} catch { throw "The image converter is not installed. From the project folder, run: npm install" }
finally { Pop-Location }

$incoming = @(Get-ChildItem -LiteralPath $heroFolder -File | Where-Object {
    ($allowedExtensions -contains $_.Extension.ToLowerInvariant()) -and ($activeNames -notcontains $_.Name)
} | Sort-Object Name)

if ($incoming.Count -eq 0) {
    Write-Host "No incoming JPG, JPEG, PNG, or WebP photographs were found in public\media\hero\. No files were changed."
    exit 0
}

if ($incoming.Count -eq 1) {
    $selected = $incoming[0]
} else {
    Write-Host "Incoming photographs:"
    for ($i = 0; $i -lt $incoming.Count; $i++) { Write-Host ("  {0}. {1}" -f ($i + 1), $incoming[$i].Name) }
    do { $choice = Read-Host "Enter the number of the photograph to process"; $number = 0; $valid = [int]::TryParse($choice, [ref]$number) -and $number -ge 1 -and $number -le $incoming.Count; if (-not $valid) { Write-Host "Enter a number from 1 to $($incoming.Count)." } } while (-not $valid)
    $selected = $incoming[$number - 1]
}

try { $details = Invoke-ImageTool @("inspect", $selected.FullName) }
catch { throw "Could not read '$($selected.Name)': $($_.Exception.Message) The source was left untouched." }
Write-Host ("Selected: {0} ({1} x {2}, {3})" -f $selected.Name, $details.width, $details.height, $details.format.ToUpperInvariant())
if ($details.width -lt 1600 -or $details.height -lt 900) {
    Write-Warning "This photo is below the recommended 1600 x 900 hero resolution. It will not be enlarged."
    $continue = Read-Host "Continue with this resolution? (Y/N)"
    if ($continue -notmatch '^(y|yes)$') { Write-Host "Cancelled. No files were changed."; exit 0 }
}

Write-Host "Choose the active photo to replace:"
for ($i = 0; $i -lt $heroSlots.Count; $i++) { Write-Host ("  {0}. {1} - {2}" -f ($i + 1), $activeNames[$i], $heroSlots[$i].name) }
do { $slotText = Read-Host "Enter 1, 2, or 3"; $slot = 0; $validSlot = [int]::TryParse($slotText, [ref]$slot) -and $slot -ge 1 -and $slot -le 3; if (-not $validSlot) { Write-Host "Enter 1, 2, or 3." } } while (-not $validSlot)
$destinationName = $activeNames[$slot - 1]
$destination = Join-Path $repoRoot $heroSlots[$slot - 1].path
Write-Host "Destination: $destinationName"
$confirmation = Read-Host "Replace this active photo with '$($selected.Name)'? (Y/N)"
if ($confirmation -notmatch '^(y|yes)$') { Write-Host "Cancelled. No files were changed."; exit 0 }

$stageFolder = Join-Path $repoRoot ".hero-photo-staging"
$backupFolder = Join-Path $stageFolder ("processed-{0}-{1}" -f (Get-Date -Format "yyyyMMdd-HHmmss-fff"), ([guid]::NewGuid().ToString("N")))
$tempOutput = Join-Path $heroFolder (".{0}.{1}.tmp.webp" -f $destinationName, ([guid]::NewGuid().ToString("N")))
$previousBackup = $null
$installed = $false
try {
    $converted = Invoke-ImageTool @("convert", $selected.FullName, $tempOutput)
    if ($converted.output.format -ne "webp" -or $converted.output.width -lt 1 -or $converted.output.height -lt 1) { throw "Converted file did not pass WebP validation." }
    New-Item -ItemType Directory -Path $backupFolder -Force | Out-Null
    if (Test-Path -LiteralPath $destination) {
        $previousBackup = Join-Path $backupFolder $destinationName
        [System.IO.File]::Replace($tempOutput, $destination, $previousBackup)
        $tempOutput = $null
        $installed = $true
    } else {
        Move-Item -LiteralPath $tempOutput -Destination $destination
        $tempOutput = $null
        $installed = $true
    }
    try { Move-Item -LiteralPath $selected.FullName -Destination (Join-Path $backupFolder $selected.Name) -ErrorAction Stop }
    catch { Write-Warning "The new hero photo is installed, but the incoming original could not be moved. It remains at: $($selected.FullName)" }
    $actualSize = (Get-Item -LiteralPath $destination).Length
    Write-Host ("Installed: {0} ({1} x {2}, {3:N0} KB)" -f $destinationName, $converted.output.width, $converted.output.height, ($actualSize / 1KB)) -ForegroundColor Green
    Write-Host "The previous active image and processed source are stored outside the public folder in: $backupFolder"
    Write-Host "Preview locally with: .\start-dev.ps1  (then open http://localhost:3000)"
} catch {
    throw "Photo replacement failed. The incoming source was left untouched. $($_.Exception.Message)"
} finally {
    if ($tempOutput -and (Test-Path -LiteralPath $tempOutput)) { Remove-Item -LiteralPath $tempOutput -Force -ErrorAction SilentlyContinue }
}
