#Requires -Version 7.0
<#
.SYNOPSIS
    Captures build output, TypeScript check, Playwright screenshots/logs, and SHA256 manifest
    into a single timestamped zip inside C:\Coding\horror-game\evidence\ for Director/Judge review.
#>
[CmdletBinding()]
param(
    [string]$ProjectRoot = "C:\Coding\horror-game",
    [switch]$SkipPlaywright
)

$ErrorActionPreference = "Stop"
Set-Location $ProjectRoot

$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$EvidenceBase = Join-Path $ProjectRoot "evidence"
$StageDir = Join-Path $EvidenceBase "stage_$Stamp"
$ZipPath = Join-Path $EvidenceBase "evidence_$Stamp.zip"
New-Item -ItemType Directory -Path $StageDir -Force | Out-Null

$SummaryLog = Join-Path $StageDir "build_and_test.log"

function Run-Logged {
    param([string]$Label, [scriptblock]$Block)
    "=== $Label ===" | Tee-Object -FilePath $SummaryLog -Append
    try {
        & $Block 2>&1 | Tee-Object -FilePath $SummaryLog -Append
    } catch {
        "ERROR in $Label : $_" | Tee-Object -FilePath $SummaryLog -Append
    }
}

# 1. Git status & diff stat
Run-Logged "GIT STATUS" { git status --short }
Run-Logged "GIT DIFF STAT" { git diff --stat }

# 2. TypeScript & Vite build check (if package.json exists)
if (Test-Path (Join-Path $ProjectRoot "package.json")) {
    Run-Logged "TSC NOEMIT" { npx tsc --noEmit }
    Run-Logged "NPM RUN BUILD" { npm run build }
} else {
    "package.json not present yet; skipping build." | Tee-Object -FilePath $SummaryLog -Append
}

# 3. Playwright headless capture (if tests exist)
if (-not $SkipPlaywright -and (Test-Path (Join-Path $ProjectRoot "tests\e2e"))) {
    Run-Logged "PLAYWRIGHT TEST" { npx playwright test --reporter=list }
    if (Test-Path (Join-Path $ProjectRoot "test-results")) {
        Copy-Item -Path (Join-Path $ProjectRoot "test-results") -Destination (Join-Path $StageDir "test-results") -Recurse -Force
    }
}

# 4. Copy any screenshots in evidence/screenshots if manually captured
if (Test-Path (Join-Path $EvidenceBase "screenshots")) {
    Copy-Item -Path (Join-Path $EvidenceBase "screenshots") -Destination (Join-Path $StageDir "screenshots") -Recurse -Force
}

# 5. Compress into single zip & compute SHA256
Compress-Archive -Path (Join-Path $StageDir "*") -DestinationPath $ZipPath -Force
$ZipHash = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash
Remove-Item -Path $StageDir -Recurse -Force

Write-Host "Evidence bundle created: $ZipPath"
Write-Host "SHA256: $ZipHash"
