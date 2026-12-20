import type { ProceduralFoley } from '../audio/ProceduralFoley';
import type { DawnLobby } from '../level/DawnLobby';
import type { MetaStore } from '../persistence/MetaStore';
import type { Captions } from '../ui/Captions';

export type EndingPhase = 'idle' | 'lobby' | 'stamping' | 'complete';

/**
 * 05:00 Bleak Dawn Lobby Ending Sequence.
 * Stamping the Demolition Clearance Clipboard plays the un-static muffled 911
 * plea from Unit 4B six months ago, persists meta-state in IndexedDB, and cuts
 * to the clinical SHIFT COMPLETE + Credits & Meta/Safety Disclosure screen.
 */
export class EndingSequence {
  private readonly lobby: DawnLobby;
  private readonly foley: ProceduralFoley;
  private readonly captions: Captions;
  private readonly metaStore: MetaStore;
  private readonly overlay: HTMLDivElement;

  private phase: EndingPhase = 'idle';
  private timerSec = 0;

  constructor(
    container: HTMLElement,
    lobby: DawnLobby,
    foley: ProceduralFoley,
    captions: Captions,
    metaStore: MetaStore,
  ) {
    this.lobby = lobby;
    this.foley = foley;
    this.captions = captions;
    this.metaStore = metaStore;

    this.overlay = document.createElement('div');
    this.overlay.id = 'qh-ending-overlay';
    this.overlay.hidden = true;
    this.overlay.style.cssText = [
      'position: fixed',
      'inset: 0',
      'display: none',
      'flex-direction: column',
      'align-items: center',
      'justify-content: center',
      'gap: 16px',
      'background: #07080a',
      'color: #d7dce2',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
      'z-index: 50',
      'padding: 32px',
      'text-align: center',
    ].join(';');

    const title = document.createElement('div');
    title.id = 'qh-ending-title';
    title.textContent = 'SHIFT COMPLETE — NEXT OPERATOR SCHEDULED';
    title.style.cssText = 'font-size: 20px; font-weight: 700; letter-spacing: 0.16em; color: #f1f4f8;';

    const sub = document.createElement('div');
    sub.textContent = 'ACOUSTIC ANOMALY SUPPRESSED — RECORDING OVERWRITTEN — OPERATOR 04 CLEARED';
    sub.style.cssText = 'font-size: 12px; letter-spacing: 0.1em; color: #ff9f33;';

    const credits = document.createElement('div');
    credits.style.cssText = [
      'margin-top: 14px',
      'max-width: 560px',
      'padding: 16px 20px',
      'border: 1px solid rgba(255, 255, 255, 0.12)',
      'background: rgba(18, 21, 26, 0.85)',
      'font-size: 12px',
      'line-height: 1.6',
      'color: #9aa4b0',
    ].join(';');
    credits.innerHTML = [
      '<div style="color:#d7dce2;font-weight:700;margin-bottom:6px;">QUIET HOURS — BLOCK 14 TELEMETRY</div>',
      '<div>CREDITS: Direction &amp; Systems Architecture · Procedural WebAudio &amp; WebGPU/TSL</div>',
      '<div style="margin-top:8px;color:#8c96a4;">META &amp; SAFETY DISCLOSURE: All persistence is strictly local in IndexedDB (quiet_hours_db). No external files, camera, or microphone are ever accessed.</div>',
    ].join('');

    const returnBtn = document.createElement('button');
    returnBtn.id = 'qh-ending-return-btn';
    returnBtn.type = 'button';
    returnBtn.textContent = '[RETURN TO TERMINAL]';
    returnBtn.style.cssText = [
      'margin-top: 10px',
      'padding: 10px 24px',
      'background: rgba(255, 159, 51, 0.14)',
      'border: 1px solid #ff9f33',
      'color: #ffd8a6',
      'font-family: inherit',
      'font-size: 13px',
      'letter-spacing: 0.14em',
      'cursor: pointer',
    ].join(';');
    returnBtn.addEventListener('click', () => {
      this.foley.playUiClick();
      window.location.reload();
    });

    this.overlay.append(title, sub, credits, returnBtn);
    container.appendChild(this.overlay);
  }

  public getPhase(): EndingPhase {
    return this.phase;
  }

  public enterLobby(): void {
    this.phase = 'lobby';
    this.timerSec = 0;
    this.overlay.hidden = true;
    this.overlay.style.display = 'none';
    this.captions.showCaption('[05:00 — GROUND FLOOR LOBBY] Sign Demolition Clearance at the front desk.', 5.0);
  }

  public triggerStamp(): void {
    if (this.phase !== 'lobby') return;
    this.phase = 'stamping';
    this.timerSec = 0;
    this.lobby.stampClipboard();
    this.foley.playStampThud();
    this.captions.setPrompt(null);
    this.captions.showCaption(
      'ACOUSTIC ANOMALY SUPPRESSED — RECORDING OVERWRITTEN — OPERATOR 04 CLEARED',
      3.5,
    );
    void this.metaStore.recordShiftEnding();
  }

  public update(dt: number, paused: boolean): void {
    if (paused) return;
    if (this.phase !== 'stamping') return;

    const prev = this.timerSec;
    this.timerSec += dt;

    // Play the muffled 911 plea from 4B six months ago while stamping
    if (prev < 1.2 && this.timerSec >= 1.2) {
      this.foley.playDoorTap();
      const voDur = this.foley.playVoiceClip('vo_911_plea');
      this.captions.showCaption(
        '[UN-STATIC TAPE — 6 MONTHS AGO] "...911? I\'m in 4B, they sealed the corridor, please—"',
        Math.max(3.2, voDur),
      );
    }

    if (this.timerSec >= 4.4) {
      this.phase = 'complete';
      this.overlay.hidden = false;
      this.overlay.style.display = 'flex';
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    }
  }

  public dispose(): void {
    this.overlay.remove();
  }
}
