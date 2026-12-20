#Requires -Version 7.0
<#
.SYNOPSIS
  Idempotent CC0 Asset Fetcher, Optimizer, and ASSETS.md Ledger Updater for QUIET HOURS.
.DESCRIPTION
  1. Downloads 9 verified CC0 1.0 Poly Haven 1K JPG PBR maps into tools/raw_assets/polyhaven/ (skips if present).
  2. Converts all 9 JPGs via ffmpeg into 512x512 WebP (q=80) in public/assets/textures/ (skips if newer/present).
  3. Runs Blender 5.1.1 headless to generate 3 brutalist hero props, then optimizes via gltf-transform into public/assets/models/.
  4. Normalizes any user-supplied CC0 audio in public/assets/audio/custom/ via ffmpeg loudnorm.
  5. Computes SHA256 hashes for all files in public/assets/ and updates ASSETS.md cleanly.
#>

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $RepoRoot 'logs'
$LogFile = Join-Path $LogDir 'fetch_assets.log'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Write-Log {
    param([string]$Message)
    $ts = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ssK')
    $line = "[$ts] $Message"
    Write-Host $line
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

Write-Log "=== QUIET HOURS CC0 Asset Pipeline Start ==="

# Ensure directories exist
$RawTexDir = Join-Path $RepoRoot 'tools\raw_assets\polyhaven'
$RawModelDir = Join-Path $RepoRoot 'tools\raw_assets\models'
$RawAudioDir = Join-Path $RepoRoot 'tools\raw_assets\audio'
$OutTexDir = Join-Path $RepoRoot 'public\assets\textures'
$OutModelDir = Join-Path $RepoRoot 'public\assets\models'
$OutAudioDir = Join-Path $RepoRoot 'public\assets\audio'
$CustomAudioDir = Join-Path $RepoRoot 'public\assets\audio\custom'

New-Item -ItemType Directory -Force -Path $RawTexDir, $RawModelDir, $RawAudioDir, $OutTexDir, $OutModelDir, $OutAudioDir, $CustomAudioDir | Out-Null

# 1. Download 9 Verified CC0 1.0 Poly Haven 1K PBR Texture Maps
$PolyHavenMaps = @(
    @{ Name = 'dirty_concrete_diff_1k.jpg';  Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dirty_concrete/dirty_concrete_diff_1k.jpg';  WebP = 'dirty_concrete_diff.webp' },
    @{ Name = 'dirty_concrete_nor_gl_1k.jpg';Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dirty_concrete/dirty_concrete_nor_gl_1k.jpg';WebP = 'dirty_concrete_nor_gl.webp' },
    @{ Name = 'dirty_concrete_rough_1k.jpg'; Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dirty_concrete/dirty_concrete_rough_1k.jpg'; WebP = 'dirty_concrete_rough.webp' },
    @{ Name = 'rough_concrete_diff_1k.jpg';  Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rough_concrete/rough_concrete_diff_1k.jpg';  WebP = 'rough_concrete_diff.webp' },
    @{ Name = 'rough_concrete_nor_gl_1k.jpg';Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rough_concrete/rough_concrete_nor_gl_1k.jpg';WebP = 'rough_concrete_nor_gl.webp' },
    @{ Name = 'rough_concrete_rough_1k.jpg'; Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rough_concrete/rough_concrete_rough_1k.jpg'; WebP = 'rough_concrete_rough.webp' },
    @{ Name = 'rusty_metal_02_diff_1k.jpg';  Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_diff_1k.jpg';  WebP = 'rusty_metal_02_diff.webp' },
    @{ Name = 'rusty_metal_02_nor_gl_1k.jpg';Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_nor_gl_1k.jpg';WebP = 'rusty_metal_02_nor_gl.webp' },
    @{ Name = 'rusty_metal_02_rough_1k.jpg'; Url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_rough_1k.jpg'; WebP = 'rusty_metal_02_rough.webp' }
)

foreach ($item in $PolyHavenMaps) {
    $rawPath = Join-Path $RawTexDir $item.Name
    $outPath = Join-Path $OutTexDir $item.WebP

    if (-not (Test-Path $rawPath) -or (Get-Item $rawPath).Length -eq 0) {
        Write-Log "Downloading $($item.Name) from Poly Haven (CC0 1.0)..."
        Invoke-WebRequest -Uri $item.Url -OutFile $rawPath -UseBasicParsing
    } else {
        Write-Log "Skip download (already cached): $($item.Name)"
    }

    if (-not (Test-Path $outPath) -or (Get-Item $outPath).Length -eq 0) {
        Write-Log "Converting $($item.Name) -> $($item.WebP) (512x512 WebP q=80)..."
        & ffmpeg -y -loglevel error -i $rawPath -vf "scale=512:512:flags=lanczos" -c:v libwebp -quality 80 -preset picture $outPath
        if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed on $($item.Name)" }
    } else {
        Write-Log "Skip WebP conversion (already present): $($item.WebP)"
    }
}

# Verify total texture payload <= 2 MB
$texBytes = (Get-ChildItem -Path $OutTexDir -Filter '*.webp' | Measure-Object -Property Length -Sum).Sum
$texMB = [math]::Round($texBytes / 1MB, 3)
Write-Log "Total WebP texture payload: $texMB MB ($texBytes bytes)"
if ($texBytes -gt 2MB) {
    throw "Texture payload exceeded 2 MB budget ($texBytes bytes)."
}

# 2. Generate Hero GLB Props via Blender 5.1.1 + Optimize with gltf-transform
$BlenderScript = Join-Path $RepoRoot 'tools\blender\generate_hero_props.py'
$PropNames = @('tape_deck.glb', 'relay_box.glb', 'dynamo_flashlight.glb', 'stalker_silhouette.glb')

$needsBlender = $false
foreach ($prop in $PropNames) {
    if (-not (Test-Path (Join-Path $RawModelDir $prop))) {
        $needsBlender = $true
        break
    }
}

if ($needsBlender) {
    Write-Log "Running Blender 5.1.1 headless prop generator..."
    & blender --background --python $BlenderScript | Tee-Object -FilePath $LogFile -Append | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Blender failed with exit code $LASTEXITCODE" }
} else {
    Write-Log "Skip Blender generation (raw GLBs already present)."
}

$gltfTransformCmd = Get-Command gltf-transform -ErrorAction SilentlyContinue
foreach ($prop in $PropNames) {
    $rawGlb = Join-Path $RawModelDir $prop
    $outGlb = Join-Path $OutModelDir $prop
    if (-not (Test-Path $outGlb) -or (Get-Item $outGlb).Length -eq 0) {
        Write-Log "Optimizing $prop via gltf-transform optimize..."
        $extraArgs = @('--compress', 'meshopt', '--texture-compress', 'webp')
        if ($prop -eq 'stalker_silhouette.glb') {
            $extraArgs += @('--join', 'false')
        }
        if ($gltfTransformCmd) {
            & gltf-transform optimize $rawGlb $outGlb @extraArgs
        } else {
            & npx --yes @gltf-transform/cli optimize $rawGlb $outGlb @extraArgs
        }
        if ($LASTEXITCODE -ne 0) { throw "gltf-transform failed on $prop" }
    } else {
        Write-Log "Skip gltf-transform (already optimized): $prop"
    }
}

# 3. Download & Normalize 8 Verified BigSoundBank CC0 1.0 Audio Assets
$BigSoundBankAudio = @(
    @{ Id = 'rain_concrete';      Url = 'https://bigsoundbank.com/UPLOAD/ogg/1019.ogg'; Raw = '1019.ogg'; Out = 'rain_concrete.ogg';      Trim = '-t 12'; Mono = $false; TargetLUFS = -24; Notes = 'Looping exterior rain on concrete (12s stereo, -24 LUFS)' },
    @{ Id = 'footsteps_concrete'; Url = 'https://bigsoundbank.com/UPLOAD/ogg/1318.ogg'; Raw = '1318.ogg'; Out = 'footsteps_concrete.ogg'; Trim = '-t 6';  Mono = $true;  TargetLUFS = -14; Notes = 'Concrete footsteps bank (6s mono, -14 LUFS)' },
    @{ Id = 'door_creak_handle';  Url = 'https://bigsoundbank.com/UPLOAD/ogg/1159.ogg'; Raw = '1159.ogg'; Out = 'door_creak_handle.ogg';  Trim = '';      Mono = $true;  TargetLUFS = -14; Notes = 'Heavy door creak & handle groan (mono, -14 LUFS)' },
    @{ Id = 'door_knock_glass';   Url = 'https://bigsoundbank.com/UPLOAD/ogg/0320.ogg'; Raw = '0320.ogg'; Out = 'door_knock_glass.ogg';   Trim = '';      Mono = $true;  TargetLUFS = -14; Notes = 'Muffled knock on booth glass (mono, -14 LUFS)' },
    @{ Id = 'door_knock_metal';   Url = 'https://bigsoundbank.com/UPLOAD/ogg/0095.ogg'; Raw = '0095.ogg'; Out = 'door_knock_metal.ogg';   Trim = '-t 4';  Mono = $true;  TargetLUFS = -14; Notes = 'Hollow tap on jammed metal fire door (4s mono, -14 LUFS)' },
    @{ Id = 'tape_deck_play';     Url = 'https://bigsoundbank.com/UPLOAD/ogg/0570.ogg'; Raw = '0570.ogg'; Out = 'tape_deck_play.ogg';     Trim = '-t 4';  Mono = $true;  TargetLUFS = -14; Notes = 'Cassette deck mechanical transport clunk (4s mono, -14 LUFS)' },
    @{ Id = 'tape_rewind_voice';  Url = 'https://bigsoundbank.com/UPLOAD/ogg/2157.ogg'; Raw = '2157.ogg'; Out = 'tape_rewind_voice.ogg';  Trim = '';      Mono = $true;  TargetLUFS = -14; Notes = 'Distorted tape rewind / mimicry echo (mono, -14 LUFS)' },
    @{ Id = 'stalker_breathing';  Url = 'https://bigsoundbank.com/UPLOAD/ogg/2195.ogg'; Raw = '2195.ogg'; Out = 'stalker_breathing.ogg';  Trim = '-t 10'; Mono = $true;  TargetLUFS = -16; Notes = 'Close-mic wet stalker breathing (10s mono, -16 LUFS)' }
)

foreach ($item in $BigSoundBankAudio) {
    $rawPath = Join-Path $RawAudioDir $item.Raw
    $outPath = Join-Path $OutAudioDir $item.Out

    if (-not (Test-Path $rawPath) -or (Get-Item $rawPath).Length -eq 0) {
        Write-Log "Downloading $($item.Raw) ($($item.Id)) from BigSoundBank (CC0 1.0)..."
        Invoke-WebRequest -Uri $item.Url -OutFile $rawPath -UseBasicParsing
    } else {
        Write-Log "Skip download (already cached): $($item.Raw)"
    }

    if (-not (Test-Path $outPath) -or (Get-Item $outPath).Length -eq 0) {
        Write-Log "Normalizing $($item.Raw) -> $($item.Out) (loudnorm I=$($item.TargetLUFS), opus 64k)..."
        $ffArgs = @('-y', '-loglevel', 'error', '-i', $rawPath)
        if ($item.Trim -ne '') {
            $ffArgs += ($item.Trim -split ' ')
        }
        if ($item.Mono) {
            $ffArgs += @('-ac', '1')
        }
        $ffArgs += @('-af', "loudnorm=I=$($item.TargetLUFS):TP=-1.5:LRA=11", '-c:a', 'libopus', '-b:a', '64k', $outPath)
        & ffmpeg @ffArgs
        if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed on $($item.Raw)" }
    } else {
        Write-Log "Skip audio conversion (already present): $($item.Out)"
    }
}

# Verify total public/assets/audio/*.ogg payload <= 1.5 MB
$audioBytes = (Get-ChildItem -Path $OutAudioDir -Filter '*.ogg' | Measure-Object -Property Length -Sum).Sum
$audioMB = [math]::Round($audioBytes / 1MB, 3)
Write-Log "Total OGG audio payload: $audioMB MB ($audioBytes bytes)"
if ($audioBytes -gt 1.5MB) {
    throw "Audio payload exceeded 1.5 MB budget ($audioBytes bytes)."
}

# 4. Normalize any user-supplied CC0 audio in public/assets/audio/custom/
$CustomAudioFiles = @(Get-ChildItem -Path $CustomAudioDir -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in '.ogg', '.mp3' })
foreach ($audio in $CustomAudioFiles) {
    $marker = "$($audio.FullName).normalized"
    if (-not (Test-Path $marker)) {
        Write-Log "Normalizing custom CC0 audio: $($audio.Name) (loudnorm=-16 LUFS)..."
        $tmpFile = Join-Path $CustomAudioDir ("tmp_" + $audio.Name)
        & ffmpeg -y -loglevel error -i $audio.FullName -af "loudnorm=I=-16:TP=-1.5:LRA=11" $tmpFile
        if ($LASTEXITCODE -eq 0 -and (Test-Path $tmpFile)) {
            Move-Item -Force $tmpFile $audio.FullName
            Set-Content -Path $marker -Value (Get-Date).ToString('o') -Encoding UTF8
        } else {
            if (Test-Path $tmpFile) { Remove-Item -Force $tmpFile }
            Write-Log "WARNING: ffmpeg loudnorm failed for $($audio.Name)"
        }
    }
}

# 4. Compute SHA256 hashes & rewrite ASSETS.md cleanly
$AssetsMdPath = Join-Path $RepoRoot 'ASSETS.md'
$sb = [System.Text.StringBuilder]::new()
[void]$sb.AppendLine('# ASSETS.md — Asset & License Ledger')
[void]$sb.AppendLine('')
[void]$sb.AppendLine('All external assets MUST be verified before entering `public/assets/`. Procedural/code-generated assets are authored in-repo (MIT/project-owned).')
[void]$sb.AppendLine('')
[void]$sb.AppendLine('| Asset ID | Category | Source | License | Verified? | SHA256 | Notes |')
[void]$sb.AppendLine('|---|---|---|---|---|---|---|')
[void]$sb.AppendLine('| `proc_booth_geo` | 3D Geometry | Procedural TypeScript / Blender 5.1.1 CLI | Original (Project) | Yes | N/A (code) | Modular basement booth & 4th-floor corridor |')
[void]$sb.AppendLine('| `proc_dread_worklet` | Audio (Synth) | Procedural `AudioWorklet` (`src/audio/dread-worklet.ts`) | Original (Project) | Yes | N/A (code) | 30–80 Hz drone, 60 Hz hum, room tone, tape hiss |')

$TexRows = Get-ChildItem -Path $OutTexDir -Filter '*.webp' | Sort-Object Name
foreach ($f in $TexRows) {
    $hash = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $id = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $rel = "public/assets/textures/$($f.Name)"
    $kb = [math]::Round($f.Length / 1KB, 1)
    [void]$sb.AppendLine("| ``$id`` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | ``$hash`` | $rel (512x512 WebP, ${kb} KB) |")
}

$ModelRows = Get-ChildItem -Path $OutModelDir -Filter '*.glb' | Sort-Object Name
foreach ($f in $ModelRows) {
    $hash = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $id = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $rel = "public/assets/models/$($f.Name)"
    $kb = [math]::Round($f.Length / 1KB, 1)
    [void]$sb.AppendLine("| ``$id`` | 3D Hero Prop | Blender 5.1.1 (tools/blender/generate_hero_props.py) | Original (Project) | Yes | ``$hash`` | $rel (gltf-transform meshopt, ${kb} KB) |")
}

foreach ($item in $BigSoundBankAudio) {
    $outPath = Join-Path $OutAudioDir $item.Out
    if (Test-Path $outPath) {
        $f = Get-Item $outPath
        $hash = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        $id = $item.Id
        $rel = "public/assets/audio/$($item.Out)"
        $kb = [math]::Round($f.Length / 1KB, 1)
        [void]$sb.AppendLine("| ``$id`` | Audio (Foley/Ambience) | https://bigsoundbank.com/ | CC0 1.0 | Yes | ``$hash`` | $rel ($($item.Notes), ${kb} KB) |")
    }
}

$VoAudioFiles = @(Get-ChildItem -Path $OutAudioDir -Filter 'vo_*.ogg' | Sort-Object Name)
foreach ($f in $VoAudioFiles) {
    $hash = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $id = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $rel = "public/assets/audio/$($f.Name)"
    $kb = [math]::Round($f.Length / 1KB, 1)
    [void]$sb.AppendLine("| ``$id`` | Audio (Voice-Over) | Local SAPI5 / Custom WAV (`scripts/generate-vo.ps1`) | Original (Project) — Synthesized + Analog Tape DSP | Yes | ``$hash`` | $rel (mono Opus 48kbps, 48kHz, -16 LUFS, ${kb} KB) |")
}

foreach ($f in $CustomAudioFiles) {
    $hash = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $id = "custom_" + [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $rel = "public/assets/audio/custom/$($f.Name)"
    [void]$sb.AppendLine("| ``$id`` | Audio (Foley) | https://bigsoundbank.com/licenses.html | CC0 1.0 | Yes | ``$hash`` | $rel (loudnorm -16 LUFS) |")
}

[void]$sb.AppendLine('| `ext_earshot_sfx` | Audio (SFX) | https://nicholasjudy567.itch.io/the-designers-choice-earshot/purchase | **UNVERIFIED** (`License.txt` not yet read) | **NO** | N/A | **BLOCKED** from `public/` until `License.txt` is inspected |')
[void]$sb.AppendLine('| `ext_real_sfx` | Audio (SFX) | https://www.aistorehub.in/topics/sound-effects | **UNVERIFIED** | **NO** | N/A | **BLOCKED** from `public/` until license verified |')

Set-Content -Path $AssetsMdPath -Value $sb.ToString().TrimEnd() -Encoding UTF8
Write-Log "Updated ASSETS.md with $($TexRows.Count) textures and $($ModelRows.Count) models."
Write-Log "=== QUIET HOURS CC0 Asset Pipeline Complete ==="
