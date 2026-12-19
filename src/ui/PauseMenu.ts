import {
  DEFAULT_KEYBINDS,
  type KeybindAction,
  type Keybinds,
  type PlayerSettings,
} from '../persistence/SettingsStore';
import type { QualityTier } from '../render/QualityManager';

const KEYBIND_ENTRIES: ReadonlyArray<{ action: KeybindAction; label: string }> = [
  { action: 'forward', label: 'MOVE FORWARD' },
  { action: 'backward', label: 'MOVE BACK' },
  { action: 'left', label: 'STRAFE LEFT' },
  { action: 'right', label: 'STRAFE RIGHT' },
  { action: 'crouch', label: 'CROUCH' },
  { action: 'interact', label: 'INTERACT' },
  { action: 'flashlight', label: 'FLASHLIGHT' },
  { action: 'decoy', label: 'DECOY CHIME' },
];

function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code.toUpperCase();
}

export interface PauseMenuCallbacks {
  onResume: () => void;
  onSettingsChange: (patch: Partial<PlayerSettings>) => void;
  onExportTelemetry?: () => void;
}

export class PauseMenu {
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
  private readonly keybindButtons = new Map<KeybindAction, HTMLButtonElement>();
  private readonly resetKeybindsButton: HTMLButtonElement;
  private readonly resumeButton: HTMLButtonElement;
  private readonly exportButton: HTMLButtonElement;
  private currentKeybinds: Keybinds;
  private listeningAction: KeybindAction | null = null;
  private readonly onSettingsChange: (patch: Partial<PlayerSettings>) => void;

  constructor(
    container: HTMLElement,
    initialSettings: PlayerSettings,
    callbacks: PauseMenuCallbacks,
  ) {
    this.onSettingsChange = callbacks.onSettingsChange;
    this.currentKeybinds = { ...initialSettings.keybinds };

    this.root = document.createElement('div');
    this.root.className = 'qh-overlay qh-pause';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-labelledby', 'qh-pause-title');
    this.root.hidden = true;

    const keybindRowsHtml = KEYBIND_ENTRIES.map(
      ({ action, label }) => `
        <div class="qh-keybind-row">
          <span>${label}</span>
          <button type="button" class="qh-keybind-btn" data-action="${action}">${formatKeyCode(initialSettings.keybinds[action])}</button>
        </div>
      `,
    ).join('');

    this.root.innerHTML = `
      <div class="qh-panel qh-panel-compact">
        <div class="qh-kicker">SHIFT SUSPENDED</div>
        <h2 id="qh-pause-title" class="qh-title-sm">PAUSED</h2>

        <div class="qh-controls" aria-label="Comfort and audio settings">
          <label class="qh-control-row">
            <span class="qh-control-label">FIELD OF VIEW</span>
            <span class="qh-control-right">
              <input id="qh-pause-fov" type="range" min="65" max="95" step="1" value="${initialSettings.fov}" />
              <span id="qh-pause-fov-val" class="qh-control-val">${initialSettings.fov}&deg;</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">HEAD-BOB</span>
            <span class="qh-control-right">
              <input id="qh-pause-headbob" type="checkbox" ${initialSettings.headBob ? 'checked' : ''} />
              <span class="qh-toggle-text">ENABLED</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">MOTION VIGNETTE</span>
            <span class="qh-control-right">
              <input id="qh-pause-vignette" type="checkbox" ${initialSettings.motionVignette ? 'checked' : ''} />
              <span class="qh-toggle-text">COMFORT</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">MASTER VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-pause-volume" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.masterVolume * 100)}" />
              <span id="qh-pause-volume-val" class="qh-control-val">${Math.round(initialSettings.masterVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">AMBIENCE VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-pause-ambience" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.ambienceVolume * 100)}" />
              <span id="qh-pause-ambience-val" class="qh-control-val">${Math.round(initialSettings.ambienceVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">SFX VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-pause-sfx" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.sfxVolume * 100)}" />
              <span id="qh-pause-sfx-val" class="qh-control-val">${Math.round(initialSettings.sfxVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">VOICE VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-pause-voice" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.voiceVolume * 100)}" />
              <span id="qh-pause-voice-val" class="qh-control-val">${Math.round(initialSettings.voiceVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">CLOSED CAPTIONS</span>
            <span class="qh-control-right">
              <input id="qh-pause-captions" type="checkbox" ${initialSettings.closedCaptions ? 'checked' : ''} />
              <span class="qh-toggle-text">DIRECTIONAL</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">QUALITY TIER</span>
            <span class="qh-control-right">
              <select id="qh-pause-quality" style="background:#10141a;color:#d7dce2;border:1px solid rgba(255,166,62,0.35);padding:4px 8px;font-family:ui-monospace,monospace;font-size:11px;">
                <option value="HIGH" ${initialSettings.qualityTier === 'HIGH' ? 'selected' : ''}>HIGH (1.0x)</option>
                <option value="MEDIUM" ${initialSettings.qualityTier === 'MEDIUM' ? 'selected' : ''}>MEDIUM (0.85x)</option>
                <option value="LOW" ${initialSettings.qualityTier === 'LOW' ? 'selected' : ''}>LOW (0.65x)</option>
              </select>
            </span>
          </label>

          <div class="qh-keybinds-section">
            <div class="qh-keybinds-header">
              <span>KEYBINDINGS</span>
              <button id="qh-reset-keybinds-btn" type="button" class="qh-keybind-reset">RESET DEFAULTS</button>
            </div>
            <div class="qh-keybinds-grid">${keybindRowsHtml}</div>
          </div>
        </div>

        <button id="qh-resume-btn" class="qh-btn-primary" type="button">RESUME SHIFT</button>
        <button id="qh-export-telemetry-btn" class="qh-btn-secondary" type="button" style="width:100%;margin-top:8px;padding:9px 14px;background:rgba(16,22,28,0.85);border:1px solid rgba(180,200,220,0.35);color:#cbd6e2;font-family:inherit;font-size:12px;letter-spacing:0.12em;cursor:pointer;">[EXPORT TELEMETRY JSON]</button>
        <div class="qh-hint">Press ESC or click Resume to lock cursor</div>
      </div>
    `;

    this.fovInput = this.root.querySelector('#qh-pause-fov') as HTMLInputElement;
    this.fovValue = this.root.querySelector('#qh-pause-fov-val') as HTMLSpanElement;
    this.headBobInput = this.root.querySelector('#qh-pause-headbob') as HTMLInputElement;
    this.motionVignetteInput = this.root.querySelector('#qh-pause-vignette') as HTMLInputElement;
    this.volumeInput = this.root.querySelector('#qh-pause-volume') as HTMLInputElement;
    this.volumeValue = this.root.querySelector('#qh-pause-volume-val') as HTMLSpanElement;
    this.ambienceInput = this.root.querySelector('#qh-pause-ambience') as HTMLInputElement;
    this.ambienceValue = this.root.querySelector('#qh-pause-ambience-val') as HTMLSpanElement;
    this.sfxInput = this.root.querySelector('#qh-pause-sfx') as HTMLInputElement;
    this.sfxValue = this.root.querySelector('#qh-pause-sfx-val') as HTMLSpanElement;
    this.voiceInput = this.root.querySelector('#qh-pause-voice') as HTMLInputElement;
    this.voiceValue = this.root.querySelector('#qh-pause-voice-val') as HTMLSpanElement;
    this.captionsInput = this.root.querySelector('#qh-pause-captions') as HTMLInputElement;
    this.qualitySelect = this.root.querySelector('#qh-pause-quality') as HTMLSelectElement;
    this.resetKeybindsButton = this.root.querySelector('#qh-reset-keybinds-btn') as HTMLButtonElement;
    this.resumeButton = this.root.querySelector('#qh-resume-btn') as HTMLButtonElement;
    this.exportButton = this.root.querySelector('#qh-export-telemetry-btn') as HTMLButtonElement;

    for (const { action } of KEYBIND_ENTRIES) {
      const btn = this.root.querySelector(`.qh-keybind-btn[data-action="${action}"]`) as HTMLButtonElement;
      this.keybindButtons.set(action, btn);
      btn.addEventListener('click', () => {
        this.startListening(action);
      });
    }

    this.resetKeybindsButton.addEventListener('click', () => {
      this.cancelListening();
      this.currentKeybinds = { ...DEFAULT_KEYBINDS };
      this.refreshKeybindButtons();
      this.onSettingsChange({ keybinds: { ...DEFAULT_KEYBINDS } });
    });

    window.addEventListener('keydown', this.handleCaptureKeyDown, true);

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

    this.resumeButton.addEventListener('click', () => {
      this.cancelListening();
      callbacks.onResume();
    });

    this.exportButton.addEventListener('click', () => {
      callbacks.onExportTelemetry?.();
    });

    container.appendChild(this.root);
  }

  private startListening(action: KeybindAction): void {
    this.listeningAction = action;
    this.refreshKeybindButtons();
  }

  private cancelListening(): void {
    if (this.listeningAction === null) return;
    this.listeningAction = null;
    this.refreshKeybindButtons();
  }

  private refreshKeybindButtons(): void {
    for (const [action, btn] of this.keybindButtons) {
      if (this.listeningAction === action) {
        btn.textContent = 'PRESS KEY...';
        btn.dataset.listening = 'true';
      } else {
        btn.textContent = formatKeyCode(this.currentKeybinds[action]);
        delete btn.dataset.listening;
      }
    }
  }

  private readonly handleCaptureKeyDown = (event: KeyboardEvent): void => {
    if (this.listeningAction === null || this.root.hidden) return;
    event.preventDefault();
    event.stopPropagation();

    if (event.code === 'Escape') {
      this.cancelListening();
      return;
    }

    const action = this.listeningAction;
    this.listeningAction = null;
    this.currentKeybinds = {
      ...this.currentKeybinds,
      [action]: event.code,
    };
    this.refreshKeybindButtons();
    this.onSettingsChange({ keybinds: { ...this.currentKeybinds } });
  };

  public isCapturingKeybind(): boolean {
    return this.listeningAction !== null;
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
    this.currentKeybinds = { ...settings.keybinds };
    this.refreshKeybindButtons();
  }

  public show(): void {
    this.root.hidden = false;
  }

  public hide(): void {
    this.cancelListening();
    this.root.hidden = true;
  }

  public isVisible(): boolean {
    return !this.root.hidden;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleCaptureKeyDown, true);
    this.root.remove();
  }
}
