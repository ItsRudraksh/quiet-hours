import type { PlayerSettings } from '../persistence/SettingsStore';

export interface SafetySplashCallbacks {
  onSettingsChange: (patch: Partial<PlayerSettings>) => void;
  onBeginShift: () => void;
}

export class SafetySplash {
  private readonly root: HTMLDivElement;
  private readonly fovInput: HTMLInputElement;
  private readonly fovValue: HTMLSpanElement;
  private readonly headBobInput: HTMLInputElement;
  private readonly volumeInput: HTMLInputElement;
  private readonly volumeValue: HTMLSpanElement;
  private readonly captionsInput: HTMLInputElement;
  private readonly beginButton: HTMLButtonElement;

  constructor(
    container: HTMLElement,
    initialSettings: PlayerSettings,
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
            <span class="qh-control-label">MASTER VOLUME</span>
            <span class="qh-control-right">
              <input id="qh-splash-volume" type="range" min="0" max="100" step="1" value="${Math.round(initialSettings.masterVolume * 100)}" />
              <span id="qh-splash-volume-val" class="qh-control-val">${Math.round(initialSettings.masterVolume * 100)}%</span>
            </span>
          </label>

          <label class="qh-control-row">
            <span class="qh-control-label">CLOSED CAPTIONS</span>
            <span class="qh-control-right">
              <input id="qh-splash-captions" type="checkbox" ${initialSettings.closedCaptions ? 'checked' : ''} />
              <span class="qh-toggle-text">DIRECTIONAL</span>
            </span>
          </label>
        </div>

        <button id="qh-begin-btn" class="qh-btn-primary" type="button">BEGIN SHIFT &mdash; 23:45</button>
        <div class="qh-hint">WASD to move &middot; Mouse to look &middot; ESC to pause &middot; F3 telemetry HUD</div>
      </div>
    `;

    this.fovInput = this.root.querySelector('#qh-splash-fov') as HTMLInputElement;
    this.fovValue = this.root.querySelector('#qh-splash-fov-val') as HTMLSpanElement;
    this.headBobInput = this.root.querySelector('#qh-splash-headbob') as HTMLInputElement;
    this.volumeInput = this.root.querySelector('#qh-splash-volume') as HTMLInputElement;
    this.volumeValue = this.root.querySelector('#qh-splash-volume-val') as HTMLSpanElement;
    this.captionsInput = this.root.querySelector('#qh-splash-captions') as HTMLInputElement;
    this.beginButton = this.root.querySelector('#qh-begin-btn') as HTMLButtonElement;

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

    this.beginButton.addEventListener('click', () => {
      callbacks.onBeginShift();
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
