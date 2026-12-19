import type { MetaState } from '../persistence/MetaStore';
import type { PlayerSettings } from '../persistence/SettingsStore';
import type { QualityTier } from '../render/QualityManager';

export interface SafetySplashCallbacks {
  onSettingsChange: (patch: Partial<PlayerSettings>) => void;
  onBeginShift: (options: { ironman: boolean }) => void;
  onResumeCheckpoint?: (checkpointHour: number) => void;
}

export class SafetySplash {
  private readonly root: HTMLDivElement;
  private readonly fovInput: HTMLInputElement;
  private readonly fovValue: HTMLSpanElement;
  private readonly headBobInput: HTMLInputElement;
  private readonly motionVignetteInput: HTMLInputElement;
  private readonly volumeInput: HTMLInputElement;
  private readonly volumeValue: HTMLSpanElement;
  private readonly ambienceInput: HTMLInputElement;
  private readonly ambienceValue: HTMLSpanElement;
  private readonly sfxInput: HTMLInputElement;
  private readonly sfxValue: HTMLSpanElement;
  private readonly voiceInput: HTMLInputElement;
  private readonly voiceValue: HTMLSpanElement;
  private readonly captionsInput: HTMLInputElement;
  private readonly qualitySelect: HTMLSelectElement;
  private readonly ironmanRow: HTMLLabelElement;
  private readonly ironmanInput: HTMLInputElement;
  private readonly metaLogEl: HTMLDivElement;
  private readonly beginButton: HTMLButtonElement;
  private readonly resumeButton: HTMLButtonElement;
  private currentCheckpointHour: number | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: PlayerSettings,
    initialMeta: MetaState,
    callbacks: SafetySplashCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'qh-overlay qh-splash';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-labelledby', 'qh-splash-title');

    this.root.innerHTML = `
      <div class="qh-panel">
        <div class="qh-kicker">BLOCK 14, MERCER ANNEX // B2 TELEMETRY</div>
        <h1 id="qh-splash-title" class="qh-title">QUIET HOURS</h1>

        <div class="qh-warnings">
          <div class="qh-warning-item">
            <strong>CONTENT WARNING:</strong> Adult psychological and narrative horror. Contains themes of isolation, dread, and unsettling spatial audio.
          </div>
          <div class="qh-warning-item">
            <strong>AUDIO RECOMMENDATION:</strong> Headphones strongly recommended for directional HRTF spatial cues.
          </div>
          <div class="qh-warning-item">
            <strong>PHOTOSENSITIVITY (WCAG 2.3.1):</strong> All lighting and visual effects are strictly capped at <strong>&le; 3 flashes/sec</strong>.
          </div>
        </div>

        <div class="qh-controls" aria-label="Calibration settings">
          <label class="qh-control-row">
            <span class="qh-control-label">FIELD OF VIEW</span>
            <span class="qh-control-right">
              <input id="qh-splash-fov" type="range" min="65" max="95" step="1" value="${initialSettings.fov}" />
              <span id="qh-splash-fov-val" class="qh-control-val">${initialSettings.fov}&deg;</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">HEAD-BOB</span>
            <span class="qh-control-right">
              <input id="qh-splash-headbob" type="checkbox" ${initialSettings.headBob ? 'checked' : ''} />
              <span class="qh-toggle-text">ENABLED</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">MOTION VIGNETTE</span>
            <span class="qh-control-right">
              <input id="qh-splash-vignette" type="checkbox" ${initialSettings.motionVignette ? 'checked' : ''} />
              <span class="qh-toggle-text">COMFORT</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">MASTER VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-splash-volume" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.masterVolume * 100)}" />
              <span id="qh-splash-volume-val" class="qh-control-val">${Math.round(initialSettings.masterVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">AMBIENCE VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-splash-ambience" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.ambienceVolume * 100)}" />
              <span id="qh-splash-ambience-val" class="qh-control-val">${Math.round(initialSettings.ambienceVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">SFX VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-splash-sfx" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.sfxVolume * 100)}" />
              <span id="qh-splash-sfx-val" class="qh-control-val">${Math.round(initialSettings.sfxVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">VOICE VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-splash-voice" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.voiceVolume * 100)}" />
              <span id="qh-splash-voice-val" class="qh-control-val">${Math.round(initialSettings.voiceVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">CLOSED CAPTIONS</span>
            <span class="qh-control-right">
              <input id="qh-splash-captions" type="checkbox" ${initialSettings.closedCaptions ? 'checked' : ''} />
              <span class="qh-toggle-text">DIRECTIONAL</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">QUALITY TIER</span>
            <span class="qh-control-right">
              <select id="qh-splash-quality" style="background:#10141a;color:#d7dce2;border:1px solid rgba(255,166,62,0.35);padding:4px 8px;font-family:ui-monospace,monospace;font-size:11px;">
                <option value="HIGH" ${initialSettings.qualityTier === 'HIGH' ? 'selected' : ''}>HIGH (1.0x + SHADOWS)</option>
                <option value="MEDIUM" ${initialSettings.qualityTier === 'MEDIUM' ? 'selected' : ''}>MEDIUM (0.85x DRS)</option>
                <option value="LOW" ${initialSettings.qualityTier === 'LOW' ? 'selected' : ''}>LOW (0.65x DRS)</option>
              </select>
            </span>
          </label>

          <label id="qh-splash-ironman-row" class="qh-control-row" ${initialMeta.ending_witnessed ? '' : 'hidden'} style="border-top: 1px solid rgba(255, 107, 97, 0.25); padding-top: 10px; margin-top: 4px;">
            <span class="qh-control-label" style="color: #ff8e86;">NIGHT SHIFT (IRONMAN)</span>
            <span class="qh-control-right">
              <input id="qh-splash-ironman" type="checkbox" />
              <span class="qh-toggle-text" style="color: #ff8e86;">NO CHECKPOINTS</span>
            </span>
          </label>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button id="qh-begin-btn" class="qh-btn-primary" type="button" style="flex:1 1 220px;">BEGIN SHIFT &mdash; 23:45</button>
          <button id="qh-resume-checkpoint-btn" class="qh-btn-secondary" type="button" hidden style="flex:1 1 180px;padding:14px 16px;border:1px solid rgba(143,209,158,0.55);background:rgba(20,38,26,0.55);color:#d8f5df;font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:13px;font-weight:600;letter-spacing:0.14em;cursor:pointer;">RESUME HOUR 00:00</button>
        </div>
        <div class="qh-hint">WASD to move &middot; Mouse to look &middot; Q decoy chime &middot; ESC to pause &middot; F3 telemetry HUD</div>
        <div id="qh-splash-meta-log" style="margin-top: 10px; font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace; font-size: 11px; letter-spacing: 0.08em; color: rgba(255, 159, 51, 0.72); text-align: right;" ${initialMeta.ending_witnessed ? '' : 'hidden'}></div>
      </div>
    `;

    this.fovInput = this.root.querySelector('#qh-splash-fov') as HTMLInputElement;
    this.fovValue = this.root.querySelector('#qh-splash-fov-val') as HTMLSpanElement;
    this.headBobInput = this.root.querySelector('#qh-splash-headbob') as HTMLInputElement;
    this.motionVignetteInput = this.root.querySelector('#qh-splash-vignette') as HTMLInputElement;
    this.volumeInput = this.root.querySelector('#qh-splash-volume') as HTMLInputElement;
    this.volumeValue = this.root.querySelector('#qh-splash-volume-val') as HTMLSpanElement;
    this.ambienceInput = this.root.querySelector('#qh-splash-ambience') as HTMLInputElement;
    this.ambienceValue = this.root.querySelector('#qh-splash-ambience-val') as HTMLSpanElement;
    this.sfxInput = this.root.querySelector('#qh-splash-sfx') as HTMLInputElement;
    this.sfxValue = this.root.querySelector('#qh-splash-sfx-val') as HTMLSpanElement;
    this.voiceInput = this.root.querySelector('#qh-splash-voice') as HTMLInputElement;
    this.voiceValue = this.root.querySelector('#qh-splash-voice-val') as HTMLSpanElement;
    this.captionsInput = this.root.querySelector('#qh-splash-captions') as HTMLInputElement;
    this.qualitySelect = this.root.querySelector('#qh-splash-quality') as HTMLSelectElement;
    this.ironmanRow = this.root.querySelector('#qh-splash-ironman-row') as HTMLLabelElement;
    this.ironmanInput = this.root.querySelector('#qh-splash-ironman') as HTMLInputElement;
    this.metaLogEl = this.root.querySelector('#qh-splash-meta-log') as HTMLDivElement;
    this.beginButton = this.root.querySelector('#qh-begin-btn') as HTMLButtonElement;
    this.resumeButton = this.root.querySelector('#qh-resume-checkpoint-btn') as HTMLButtonElement;

    this.syncMeta(initialMeta);

    this.fovInput.addEventListener('input', () => {
      const fov = Number(this.fovInput.value);
      this.fovValue.textContent = `${fov}°`;
      callbacks.onSettingsChange({ fov });
    });

    this.headBobInput.addEventListener('change', () => {
      callbacks.onSettingsChange({ headBob: this.headBobInput.checked });
    });

    this.motionVignetteInput.addEventListener('change', () => {
      callbacks.onSettingsChange({ motionVignette: this.motionVignetteInput.checked });
    });

    this.volumeInput.addEventListener('input', () => {
      const pct = Number(this.volumeInput.value);
      this.volumeValue.textContent = `${pct}%`;
      callbacks.onSettingsChange({ masterVolume: pct / 100 });
    });

    this.ambienceInput.addEventListener('input', () => {
      const pct = Number(this.ambienceInput.value);
      this.ambienceValue.textContent = `${pct}%`;
      callbacks.onSettingsChange({ ambienceVolume: pct / 100 });
    });

    this.sfxInput.addEventListener('input', () => {
      const pct = Number(this.sfxInput.value);
      this.sfxValue.textContent = `${pct}%`;
      callbacks.onSettingsChange({ sfxVolume: pct / 100 });
    });

    this.voiceInput.addEventListener('input', () => {
      const pct = Number(this.voiceInput.value);
      this.voiceValue.textContent = `${pct}%`;
      callbacks.onSettingsChange({ voiceVolume: pct / 100 });
    });

    this.captionsInput.addEventListener('change', () => {
      callbacks.onSettingsChange({ closedCaptions: this.captionsInput.checked });
    });

    this.qualitySelect.addEventListener('change', () => {
      callbacks.onSettingsChange({ qualityTier: this.qualitySelect.value as QualityTier });
    });

    this.ironmanInput.addEventListener('change', () => {
      this.updateResumeVisibility();
    });

    this.beginButton.addEventListener('click', () => {
      const ironman = initialMeta.ending_witnessed || !this.ironmanRow.hidden
        ? this.ironmanInput.checked
        : false;
      callbacks.onBeginShift({ ironman });
    });

    this.resumeButton.addEventListener('click', () => {
      if (this.currentCheckpointHour !== null && !this.ironmanInput.checked) {
        callbacks.onResumeCheckpoint?.(this.currentCheckpointHour);
      }
    });

    container.appendChild(this.root);
  }

  private updateResumeVisibility(): void {
    const canResume =
      this.currentCheckpointHour !== null &&
      this.currentCheckpointHour >= 0 &&
      this.currentCheckpointHour <= 4 &&
      !this.ironmanInput.checked;
    this.resumeButton.hidden = !canResume;
    if (canResume && this.currentCheckpointHour !== null) {
      const hh = String(this.currentCheckpointHour).padStart(2, '0');
      this.resumeButton.textContent = `RESUME HOUR ${hh}:00`;
    }
  }

  public syncMeta(meta: MetaState): void {
    const unlocked = meta.ending_witnessed;
    this.ironmanRow.hidden = !unlocked;
    this.ironmanRow.style.display = unlocked ? 'flex' : 'none';
    if (!unlocked) {
      this.ironmanInput.checked = false;
    }
    this.currentCheckpointHour = meta.checkpoint_hour;
    this.updateResumeVisibility();
    this.metaLogEl.hidden = !unlocked;
    if (unlocked) {
      const ts = meta.last_shift_iso || 'UNKNOWN';
      this.metaLogEl.textContent = `PRIOR SHIFT LOGGED: ${ts} // SHIFTS: ${meta.shift_count}`;
    } else {
      this.metaLogEl.textContent = '';
    }
  }

  public sync(settings: PlayerSettings): void {
    this.fovInput.value = String(settings.fov);
    this.fovValue.textContent = `${settings.fov}°`;
    this.headBobInput.checked = settings.headBob;
    this.motionVignetteInput.checked = settings.motionVignette;
    const pct = Math.round(settings.masterVolume * 100);
    this.volumeInput.value = String(pct);
    this.volumeValue.textContent = `${pct}%`;
    const ambPct = Math.round(settings.ambienceVolume * 100);
    this.ambienceInput.value = String(ambPct);
    this.ambienceValue.textContent = `${ambPct}%`;
    const sfxPct = Math.round(settings.sfxVolume * 100);
    this.sfxInput.value = String(sfxPct);
    this.sfxValue.textContent = `${sfxPct}%`;
    const voicePct = Math.round(settings.voiceVolume * 100);
    this.voiceInput.value = String(voicePct);
    this.voiceValue.textContent = `${voicePct}%`;
    this.captionsInput.checked = settings.closedCaptions;
    this.qualitySelect.value = settings.qualityTier;
  }

  public hide(): void {
    this.root.hidden = true;
  }

  public show(): void {
    this.root.hidden = false;
  }

  public isVisible(): boolean {
    return !this.root.hidden;
  }

  public dispose(): void {
    this.root.remove();
  }
}
