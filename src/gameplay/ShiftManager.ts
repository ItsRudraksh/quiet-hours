import type { FloorFourCorridor } from '../level/FloorFourCorridor';

const BREAKER_COUNTDOWN_SEC = 90.0; // 01:30
const RELAY_4A_DRIFT_DELAY_SEC = 20.0; // 20s after RELAY 4B calibrated

export class ShiftManager {
  private readonly corridor: FloorFourCorridor;
  private readonly failOverlay: HTMLDivElement;
  private readonly onRetry: () => void;

  private active = false;
  private failed = false;
  private countdownSec: number | null = null;
  private relay4BComplete = false;
  private relay4ADelaySec = -1;

  constructor(container: HTMLElement, corridor: FloorFourCorridor, onRetry: () => void) {
    this.corridor = corridor;
    this.onRetry = onRetry;

    // Clinical shift termination overlay
    this.failOverlay = document.createElement('div');
    this.failOverlay.hidden = true;
    this.failOverlay.style.cssText = [
      'position: fixed',
      'inset: 0',
      'display: none',
      'flex-direction: column',
      'align-items: center',
      'justify-content: center',
      'gap: 18px',
      'background: rgba(18, 3, 3, 0.88)',
      'color: #ffd0cc',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
      'z-index: 40',
      'padding: 24px',
      'text-align: center',
    ].join(';');

    const title = document.createElement('div');
    title.textContent = 'SHIFT TERMINATED — MAGNETIC LOCK FAILURE';
    title.style.cssText = 'font-size: 20px; font-weight: 700; letter-spacing: 0.14em; color: #ff6b61;';

    const sub = document.createElement('div');
    sub.textContent = 'BLOCK 14 // FLOOR 4 BREAKER TRIPPED — CONTAINMENT SEAL ENGAGED';
    sub.style.cssText = 'font-size: 13px; letter-spacing: 0.08em; color: rgba(255, 208, 204, 0.8);';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.textContent = '[RETRY]';
    retryBtn.style.cssText = [
      'margin-top: 8px',
      'padding: 10px 26px',
      'background: rgba(90, 14, 14, 0.85)',
      'border: 1px solid #ff6b61',
      'color: #fff',
      'font-family: inherit',
      'font-size: 14px',
      'letter-spacing: 0.14em',
      'cursor: pointer',
    ].join(';');
    retryBtn.addEventListener('click', () => {
      this.onRetry();
    });

    this.failOverlay.append(title, sub, retryBtn);
    container.appendChild(this.failOverlay);
  }

  public startCorridorShift(): void {
    this.active = true;
    this.failed = false;
    this.relay4BComplete = false;
    this.relay4ADelaySec = -1;
    this.countdownSec = BREAKER_COUNTDOWN_SEC;
    this.failOverlay.hidden = true;
    this.failOverlay.style.display = 'none';
    this.corridor.setEmergencyRed(false);
    this.corridor.setRelayState('RELAY 4B', 'drifting');
    this.corridor.setRelayState('RELAY 4A', 'nominal');
  }

  public isActive(): boolean {
    return this.active;
  }

  public isFailed(): boolean {
    return this.failed;
  }

  public getCountdown(): number | null {
    return this.countdownSec;
  }

  public onRelayCalibrated(relayId: 'RELAY 4A' | 'RELAY 4B'): void {
    this.countdownSec = null;
    if (relayId === 'RELAY 4B' && !this.relay4BComplete) {
      this.relay4BComplete = true;
      this.relay4ADelaySec = RELAY_4A_DRIFT_DELAY_SEC;
    }
  }

  public update(dt: number, paused: boolean): void {
    if (!this.active || paused || this.failed) return;

    // Schedule RELAY 4A drift 20s after RELAY 4B calibration
    if (this.relay4ADelaySec > 0) {
      this.relay4ADelaySec -= dt;
      if (this.relay4ADelaySec <= 0) {
        this.relay4ADelaySec = -1;
        this.corridor.setRelayState('RELAY 4A', 'drifting');
        this.countdownSec = BREAKER_COUNTDOWN_SEC;
      }
    }

    if (this.countdownSec !== null) {
      this.countdownSec -= dt;
      if (this.countdownSec <= 0) {
        this.countdownSec = 0;
        this.failed = true;
        this.corridor.setEmergencyRed(true);
        this.failOverlay.hidden = false;
        this.failOverlay.style.display = 'flex';
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
      }
    }
  }

  public dispose(): void {
    this.failOverlay.remove();
  }
}
