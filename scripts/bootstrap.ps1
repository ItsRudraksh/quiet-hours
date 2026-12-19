#Requires -Version 7.0
<#
.SYNOPSIS
    Idempotent PowerShell 7 bootstrap script for QUIET HOURS (C:\Coding\horror-game).
.DESCRIPTION
    Verifies local toolchain, creates directory structure, checks/installs optional CLI tools
    via winget/npm, verifies file hashes of workspace docs, and logs everything to logs/bootstrap.log.
#>
[CmdletBinding()]
param(
    [string]$ProjectRoot = "C:\Coding\horror-game",
    [switch]$InstallGlobalGltfTransform
)

$ErrorActionPreference = "Stop"
$LogDir = Join-Path $ProjectRoot "logs"
New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
$LogFile = Join-Path $LogDir ("bootstrap_" + (Get-Date -Format "yyyyMMdd_HHmmss") + ".log")

function Write-Log {
    param([string]$Message, [string]$Level = "INFO")
    $line = "[{0}] [{1}] {2}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Level, $Message
    Write-Host $line
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

Write-Log "Starting QUIET HOURS bootstrap in $ProjectRoot"

# 1. Ensure folder structure (idempotent)
$Dirs = @(
    "docs", "scripts", "logs", "evidence", "tools\blender",
    "tests\e2e", "public\assets\models", "public\assets\textures", "public\assets\audio",
    "src\ecs", "src\render", "src\level", "src\audio", "src\ai", "src\ui", "src\persistence", "src\narrative",
    ".agents\skills", ".agents\workflows"
)
foreach ($d in $Dirs) {
    $full = Join-Path $ProjectRoot $d
    if (-not (Test-Path $full)) {
        New-Item -ItemType Directory -Path $full -Force | Out-Null
        Write-Log "Created directory: $d"
    }
}

# 2. Verify required toolchain
$Tools = @(
    @{ Name = "node";    Args = @("-v") },
    @{ Name = "npm";     Args = @("-v") },
    @{ Name = "git";     Args = @("--version") },
    @{ Name = "blender"; Args = @("--version") },
    @{ Name = "ffmpeg";  Args = @("-version") },
    @{ Name = "agy";     Args = @("--version") }
)

foreach ($t in $Tools) {
    $cmd = Get-Command $t.Name -ErrorAction SilentlyContinue
    if ($cmd) {
        try {
            $ver = (& $t.Name @($t.Args) 2>&1 | Select-Object -First 1)
            Write-Log "FOUND $($t.Name): $ver ($($cmd.Source))"
        } catch {
            Write-Log "FOUND $($t.Name) at $($cmd.Source) (version check returned non-zero)" "WARN"
        }
    } else {
        Write-Log "MISSING $($t.Name). Install via winget or verify PATH." "WARN"
    }
}

# 3. Optional gltf-transform CLI install (idempotent)
if ($InstallGlobalGltfTransform) {
    if (-not (Get-Command "gltf-transform" -ErrorAction SilentlyContinue)) {
        Write-Log "Installing @gltf-transform/cli globally via npm..."
        npm install -g @gltf-transform/cli | Tee-Object -FilePath $LogFile -Append
    } else {
        Write-Log "gltf-transform already installed."
    }
}

# 4. Initialize git repo if missing
Set-Location $ProjectRoot
if (-not (Test-Path (Join-Path $ProjectRoot ".git"))) {
    git init | Out-Null
    Write-Log "Initialized local git repository."
}

# 5. Record SHA256 hashes of core governance files
Write-Log "Computing SHA256 hashes for core workspace files..."
$CoreFiles = @("GEMINI.md", "MEMORIES.md", "DECISIONS.md", "ASSETS.md")
foreach ($f in $CoreFiles) {
    $p = Join-Path $ProjectRoot $f
    if (Test-Path $p) {
        $h = (Get-FileHash -Path $p -Algorithm SHA256).Hash
        Write-Log "HASH $f : $h"
    } else {
        Write-Log "Core file missing: $f" "WARN"
    }
}

# 6. Hybrid GPU Pin Reminder (RTX 3050 Laptop)
Write-Log "GPU NOTE: Ensure Chrome/Edge is pinned to 'High Performance (NVIDIA RTX 3050 Laptop GPU)' in Windows Settings -> System -> Display -> Graphics."

Write-Log "Bootstrap complete. Log saved to $LogFile"
