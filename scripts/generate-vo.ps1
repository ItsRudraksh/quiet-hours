#Requires -Version 7.0
<#
.SYNOPSIS
  Idempotent Offline VO Synthesizer & Analog Cassette/Intercom DSP Pipeline for QUIET HOURS.
.DESCRIPTION
  Generates 5 mono Opus .ogg (48 kbps, -16 LUFS, 48 kHz) narrative voice-over clips
  into public/assets/audio/:
    - vo_checkin.ogg
    - vo_tape1.ogg
    - vo_tape2.ogg
    - vo_tape3_betrayal.ogg
    - vo_911_plea.ogg
  If public/assets/audio/custom/<id>.wav exists, processes that file instead of SAPI5 synthesis.
  Otherwise synthesizes locally via Windows SAPI5 (System.Speech.Synthesis.SpeechSynthesizer)
  and processes through an FFmpeg analog cassette/intercom DSP chain (bandpass, compression,
  echo, subtle tape flutter/hiss, loudnorm -16 LUFS).
  Enforces total public/assets/audio/*.ogg <= 1.5 MB.
#>

param(
    [switch]$Force
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $RepoRoot 'logs'
$LogFile = Join-Path $LogDir 'generate_vo.log'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Write-Log {
    param([string]$Message)
    $ts = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ssK')
    $line = "[$ts] $Message"
    Write-Host $line
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

Write-Log "=== QUIET HOURS Narrative VO Pipeline Start ==="

$RawVoDir = Join-Path $RepoRoot 'tools\raw_assets\vo'
$OutAudioDir = Join-Path $RepoRoot 'public\assets\audio'
$CustomAudioDir = Join-Path $RepoRoot 'public\assets\audio\custom'
New-Item -ItemType Directory -Force -Path $RawVoDir, $OutAudioDir, $CustomAudioDir | Out-Null

Add-Type -AssemblyName System.Speech

$Clips = @(
    @{
        Id       = 'vo_checkin'
        Out      = 'vo_checkin.ogg'
        Text     = 'Operator zero four. Floor four relays online. Building empty.'
        Rate     = -1
        Voice    = 'David'
        NoiseAmp = 0.004
        DspChain = 'vibrato=f=2.2:d=0.08,highpass=f=320,lowpass=f=3100,acompressor=threshold=-18dB:ratio=4,aecho=0.8:0.7:28:0.25'
        Notes    = 'Dry close-mic cassette check-in (mono, 48kHz, -16 LUFS)'
    },
    @{
        Id       = 'vo_tape1'
        Out      = 'vo_tape1.ogg'
        Text     = "Buzzer four B won't stop ringing. Building's supposed to be empty."
        Rate     = -2
        Voice    = 'Mark'
        NoiseAmp = 0.006
        DspChain = 'asetrate=48000*0.93,aresample=48000,vibrato=f=2.6:d=0.11,highpass=f=320,lowpass=f=2900,acompressor=threshold=-18dB:ratio=4,aecho=0.8:0.7:28:0.25'
        Notes    = 'Prior dispatcher Tape Log #1, slower/lower pitch (mono, 48kHz, -16 LUFS)'
    },
    @{
        Id       = 'vo_tape2'
        Out      = 'vo_tape2.ogg'
        Text     = "Why are we tuning relays inside a kid's room? These aren't structural sensors."
        Rate     = 1
        Voice    = 'David'
        NoiseAmp = 0.007
        DspChain = 'vibrato=f=3.4:d=0.15,highpass=f=340,lowpass=f=3000,acompressor=threshold=-18dB:ratio=4,aecho=0.8:0.7:28:0.25'
        Notes    = 'Urgent degraded Tape Log #2 (mono, 48kHz, -16 LUFS)'
    },
    @{
        Id       = 'vo_tape3_betrayal'
        Out      = 'vo_tape3_betrayal.ogg'
        Text     = 'Unit four B intercom. False alarm. Muting channel.'
        Rate     = -1
        Voice    = 'Mark'
        NoiseAmp = 0.011
        DspChain = 'vibrato=f=2.4:d=0.10,highpass=f=320,lowpass=f=3100,acompressor=threshold=-18dB:ratio=4,aecho=0.8:0.7:28:0.25'
        Notes    = 'Cold clinical operator Tape Log #3, heavy tape hiss (mono, 48kHz, -16 LUFS)'
    },
    @{
        Id       = 'vo_911_plea'
        Out      = 'vo_911_plea.ogg'
        Text     = "Please... unit four B... the lock won't open... can anyone hear me?"
        Rate     = -2
        Voice    = 'Zira'
        NoiseAmp = 0.008
        DspChain = 'vibrato=f=3.0:d=0.14,highpass=f=420,lowpass=f=2400,acompressor=threshold=-18dB:ratio=4,aecho=0.8:0.75:45|90:0.35|0.2'
        Notes    = 'Muffled 911 intercom plea, heavy bandpass + distant room echo (mono, 48kHz, -16 LUFS)'
    }
)

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$installedVoices = @($synth.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name })

try {
    foreach ($clip in $Clips) {
        $outPath = Join-Path $OutAudioDir $clip.Out
        $customWav = Join-Path $CustomAudioDir "$($clip.Id).wav"
        $rawWav = Join-Path $RawVoDir "$($clip.Id).wav"

        $hasCustom = Test-Path $customWav
        $needsBuild = $Force -or (-not (Test-Path $outPath)) -or ((Get-Item $outPath).Length -eq 0)
        if (-not $needsBuild -and $hasCustom) {
            if ((Get-Item $customWav).LastWriteTimeUtc -gt (Get-Item $outPath).LastWriteTimeUtc) {
                $needsBuild = $true
            }
        }

        if (-not $needsBuild) {
            Write-Log "Skip VO (already present): $($clip.Out)"
            continue
        }

        if ($hasCustom) {
            Write-Log "Using user-supplied WAV for $($clip.Id): $customWav"
            $sourceWav = $customWav
        } else {
            $matchedVoice = $installedVoices | Where-Object { $_ -like "*$($clip.Voice)*" } | Select-Object -First 1
            if ($matchedVoice) {
                $synth.SelectVoice($matchedVoice)
            }
            $synth.Rate = $clip.Rate
            $synth.Volume = 100
            Write-Log "Synthesizing SAPI5 ($($synth.Voice.Name), rate=$($clip.Rate)) -> $($clip.Id).wav"
            $synth.SetOutputToWaveFile($rawWav)
            $synth.Speak($clip.Text)
            $synth.SetOutputToNull()
            $sourceWav = $rawWav
        }

        # Analog cassette/intercom DSP chain + subtle tape hiss + loudnorm -16 LUFS -> 48kHz mono 48kbps Opus
        $filterComplex = "[0:a]aformat=sample_rates=48000:channel_layouts=mono,$($clip.DspChain)[voice];anoisesrc=color=pink:r=48000:a=$($clip.NoiseAmp)[hiss];[voice][hiss]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[out]"

        Write-Log "Applying analog cassette DSP -> $($clip.Out)..."
        & ffmpeg -y -loglevel error -i $sourceWav -filter_complex $filterComplex -map '[out]' -ac 1 -ar 48000 -c:a libopus -b:a 48k $outPath
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $outPath) -or (Get-Item $outPath).Length -eq 0) {
            throw "ffmpeg VO DSP failed on $($clip.Id)"
        }
    }
}
finally {
    $synth.Dispose()
}

# Verify total public/assets/audio/*.ogg payload <= 1.5 MB
$audioBytes = (Get-ChildItem -Path $OutAudioDir -Filter '*.ogg' | Measure-Object -Property Length -Sum).Sum
$audioMB = [math]::Round($audioBytes / 1MB, 3)
$voBytes = (Get-ChildItem -Path $OutAudioDir -Filter 'vo_*.ogg' | Measure-Object -Property Length -Sum).Sum
$voKB = [math]::Round($voBytes / 1KB, 1)
Write-Log "VO OGG payload: $voKB KB ($voBytes bytes) | Total OGG payload: $audioMB MB ($audioBytes bytes)"
if ($audioBytes -gt 1.5MB) {
    throw "Audio payload exceeded 1.5 MB budget ($audioBytes bytes)."
}

Write-Log "=== QUIET HOURS Narrative VO Pipeline Complete ==="
