import type { FloorFourCorridor, RelayId } from '../level/FloorFourCorridor';
import type { ShiftPhase } from '../narrative/ShiftProgression';

const BREAKER_COUNTDOWN_SEC = 90.0; // 01:30
const NEXT_HOUR_DRIFT_DELAY_SEC = 5.0;

export class ShiftManager {
  private readonly corridor: FloorFourCorridor;
  private readonly failOverlay: HTMLDivElement;
  private readonly failTitleEl: HTMLDivElement;
  private readonly retryBtn: HTMLButtonElement;
  private readonly onRetry: () => void;

  private active = false;
  private failed = false;
  private ironman = false;
  private countdownSec: number | null = null;
  private pendingNextRelay: RelayId | null = null;
  private nextRelayDelaySec = -1;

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
    this.failTitleEl = title;
    title.textContent = 'SHIFT TERMINATED — MAGNETIC LOCK FAILURE';
    title.style.cssText = 'font-size: 20px; font-weight: 700; letter-spacing: 0.14em; color: #ff6b61;';

    const sub = document.createElement('div');
    sub.textContent = 'BLOCK 14 // FLOOR 4 BREAKER TRIPPED — CONTAINMENT SEAL ENGAGED';
    sub.style.cssText = 'font-size: 13px; letter-spacing: 0.08em; color: rgba(255, 208, 204, 0.8);';

    const retryBtn = document.createElement('button');
    this.retryBtn = retryBtn;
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

  public isIronman(): boolean {
    return this.ironman;
  }

  public setIronman(ironman: boolean): void {
    this.ironman = ironman;
    this.failTitleEl.textContent = ironman
      ? 'IRONMAN SHIFT TERMINATED — RESETTING TO 23:45'
      : 'SHIFT TERMINATED — MAGNETIC LOCK FAILURE';
    this.retryBtn.textContent = ironman ? '[RESTART 23:45]' : '[RETRY]';
  }

  public startCorridorShift(phase: ShiftPhase = 'hour_00'): void {
    this.active = true;
    this.failed = false;
    this.pendingNextRelay = null;
    this.nextRelayDelaySec = -1;
    this.failOverlay.hidden = true;
    this.failOverlay.style.display = 'none';
    this.corridor.setEmergencyRed(false);

    const allRelays: RelayId[] = ['RELAY 4A', 'RELAY 4B', 'RELAY 4C', 'RELAY 4D', 'RELAY 4B-CORE'];
    for (const r of allRelays) {
      this.corridor.setRelayState(r, 'nominal');
    }

    const activeRelay: RelayId | null =
      phase === 'hour_00'
        ? 'RELAY 4B'
        : phase === 'hour_01'
          ? 'RELAY 4A'
          : phase === 'hour_02'
            ? 'RELAY 4C'
            : phase === 'hour_03'
              ? 'RELAY 4D'
              : phase === 'climax_4b'
                ? 'RELAY 4B-CORE'
                : null;

    if (activeRelay) {
      this.corridor.setRelayState(activeRelay, 'drifting');
      this.countdownSec = BREAKER_COUNTDOWN_SEC;
    } else {
      this.countdownSec = null;
    }
  }

  public stopShift(): void {
    this.active = false;
    this.countdownSec = null;
    this.pendingNextRelay = null;
    this.nextRelayDelaySec = -1;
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

  public onRelayCalibrated(relayId: RelayId): void {
    this.countdownSec = null;
    if (relayId === 'RELAY 4B') {
      this.pendingNextRelay = 'RELAY 4A';
      this.nextRelayDelaySec = NEXT_HOUR_DRIFT_DELAY_SEC;
    } else if (relayId === 'RELAY 4A') {
      this.pendingNextRelay = 'RELAY 4C';
      this.nextRelayDelaySec = NEXT_HOUR_DRIFT_DELAY_SEC;
    } else if (relayId === 'RELAY 4C') {
      this.pendingNextRelay = 'RELAY 4D';
      this.nextRelayDelaySec = NEXT_HOUR_DRIFT_DELAY_SEC;
    } else {
      this.pendingNextRelay = null;
      this.nextRelayDelaySec = -1;
    }
  }

  public update(dt: number, paused: boolean): void {
    if (!this.active || paused || this.failed) return;

    if (this.nextRelayDelaySec > 0 && this.pendingNextRelay) {
      this.nextRelayDelaySec -= dt;
      if (this.nextRelayDelaySec <= 0) {
        const next = this.pendingNextRelay;
        this.pendingNextRelay = null;
        this.nextRelayDelaySec = -1;
        this.corridor.setRelayState(next, 'drifting');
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
