import type { PlayerSettings } from '../persistence/SettingsStore';
import type { QualityTier } from '../render/QualityManager';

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
  private readonly volumeInput: HTMLInputElement;
  private readonly volumeValue: HTMLSpanElement;
  private readonly captionsInput: HTMLInputElement;
  private readonly qualitySelect: HTMLSelectElement;
  private readonly resumeButton: HTMLButtonElement;
  private readonly exportButton: HTMLButtonElement;

  constructor(
    container: HTMLElement,
    initialSettings: PlayerSettings,
    callbacks: PauseMenuCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'qh-overlay qh-pause';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-labelledby', 'qh-pause-title');
    this.root.hidden = true;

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
            <span class="qh-control-label">MASTER VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-pause-volume" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.masterVolume * 100)}" />
              <span id="qh-pause-volume-val" class="qh-control-val">${Math.round(initialSettings.masterVolume * 100)}%</span>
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
        </div>

        <button id="qh-resume-btn" class="qh-btn-primary" type="button">RESUME SHIFT</button>
        <button id="qh-export-telemetry-btn" class="qh-btn-secondary" type="button" style="width:100%;margin-top:8px;padding:9px 14px;background:rgba(16,22,28,0.85);border:1px solid rgba(180,200,220,0.35);color:#cbd6e2;font-family:inherit;font-size:12px;letter-spacing:0.12em;cursor:pointer;">[EXPORT TELEMETRY JSON]</button>
        <div class="qh-hint">Press ESC or click Resume to lock cursor</div>
      </div>
    `;

    this.fovInput = this.root.querySelector('#qh-pause-fov') as HTMLInputElement;
    this.fovValue = this.root.querySelector('#qh-pause-fov-val') as HTMLSpanElement;
    this.headBobInput = this.root.querySelector('#qh-pause-headbob') as HTMLInputElement;
    this.volumeInput = this.root.querySelector('#qh-pause-volume') as HTMLInputElement;
    this.volumeValue = this.root.querySelector('#qh-pause-volume-val') as HTMLSpanElement;
    this.captionsInput = this.root.querySelector('#qh-pause-captions') as HTMLInputElement;
    this.qualitySelect = this.root.querySelector('#qh-pause-quality') as HTMLSelectElement;
    this.resumeButton = this.root.querySelector('#qh-resume-btn') as HTMLButtonElement;
    this.exportButton = this.root.querySelector('#qh-export-telemetry-btn') as HTMLButtonElement;

    this.fovInput.addEventListener('input', () => {
      const fov = Number(this.fovInput.value);
      this.fovValue.textContent = `${fov}°`;
      callbacks.onSettingsChange({ fov });
    });

    this.headBobInput.addEventListener('change', () => {
      callbacks.onSettingsChange({ headBob: this.headBobInput.checked });
    });

    this.volumeInput.addEventListener('input', () => {
      const pct = Number(this.volumeInput.value);
      this.volumeValue.textContent = `${pct}%`;
      callbacks.onSettingsChange({ masterVolume: pct / 100 });
    });

    this.captionsInput.addEventListener('change', () => {
      callbacks.onSettingsChange({ closedCaptions: this.captionsInput.checked });
    });

    this.qualitySelect.addEventListener('change', () => {
      callbacks.onSettingsChange({ qualityTier: this.qualitySelect.value as QualityTier });
    });

    this.resumeButton.addEventListener('click', () => {
      callbacks.onResume();
    });

    this.exportButton.addEventListener('click', () => {
      callbacks.onExportTelemetry?.();
    });

    container.appendChild(this.root);
  }

  public sync(settings: PlayerSettings): void {
    this.fovInput.value = String(settings.fov);
    this.fovValue.textContent = `${settings.fov}°`;
    this.headBobInput.checked = settings.headBob;
    const pct = Math.round(settings.masterVolume * 100);
    this.volumeInput.value = String(pct);
    this.volumeValue.textContent = `${pct}%`;
    this.captionsInput.checked = settings.closedCaptions;
    this.qualitySelect.value = settings.qualityTier;
  }

  public show(): void {
    this.root.hidden = false;
  }

  public hide(): void {
    this.root.hidden = true;
  }

  public isVisible(): boolean {
    return !this.root.hidden;
  }

  public dispose(): void {
    this.root.remove();
  }
}
