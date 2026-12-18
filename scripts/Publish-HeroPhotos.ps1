[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$publisher = Join-Path $PSScriptRoot "Publish-WebsitePhotos.ps1"
if (-not (Test-Path -LiteralPath $publisher -PathType Leaf)) { throw "Shared photo publisher is missing: $publisher" }
& $publisher -Scope Hero -CommitMessage "Update Axe Build homepage hero photography"
