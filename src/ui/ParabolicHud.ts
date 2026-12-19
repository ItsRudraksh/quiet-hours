import type { ScopeSpike } from '../gameplay/ParabolicScope';

/**
 * Diegetic green-phosphor circular parabolic acoustic scope overlay.
 * Appears while holding [Right Mouse Button].
 */
export class ParabolicHud {
  private readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly batteryEl: HTMLDivElement;
  private readonly timerEl: HTMLDivElement;
  private readonly calibWrap: HTMLDivElement;
  private readonly calibFill: HTMLDivElement;
  private readonly calibLabel: HTMLDivElement;
  private readonly size = 320;

  constructor(container: HTMLElement) {
    // Scope overlay (hidden unless holding RMB)
    this.root = document.createElement('div');
    this.root.hidden = true;
    this.root.style.cssText = [
      'position: fixed',
      'inset: 0',
      'display: none',
      'align-items: center',
      'justify-content: center',
      'pointer-events: none',
      'z-index: 18',
      'background: radial-gradient(circle at center, rgba(10,32,18,0.18) 0%, rgba(0,8,4,0.68) 42%, rgba(0,0,0,0.88) 100%)',
    ].join(';');

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.canvas.style.cssText = 'width: 320px; height: 320px; filter: drop-shadow(0 0 18px rgba(56,255,124,0.28));';
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create 2D context for ParabolicHud.');
    }
    this.ctx = ctx;
    this.root.appendChild(this.canvas);
    container.appendChild(this.root);

    // Compact bottom-left status readout (battery + controls)
    this.batteryEl = document.createElement('div');
    this.batteryEl.hidden = true;
    this.batteryEl.style.cssText = [
      'position: fixed',
      'left: 18px',
      'bottom: 18px',
      'padding: 6px 12px',
      'background: rgba(6, 9, 12, 0.82)',
      'border: 1px solid rgba(255, 168, 72, 0.35)',
      'color: #ffd6a1',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
      'font-size: 12px',
      'letter-spacing: 0.08em',
      'pointer-events: none',
      'z-index: 14',
    ].join(';');
    container.appendChild(this.batteryEl);

    // Top-right breaker countdown timer
    this.timerEl = document.createElement('div');
    this.timerEl.hidden = true;
    this.timerEl.style.cssText = [
      'position: fixed',
      'right: 18px',
      'top: 18px',
      'padding: 7px 14px',
      'background: rgba(18, 6, 6, 0.86)',
      'border: 1px solid rgba(255, 72, 56, 0.65)',
      'color: #ff9c94',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
      'font-size: 14px',
      'font-weight: 700',
      'letter-spacing: 0.12em',
      'pointer-events: none',
      'z-index: 16',
    ].join(';');
    container.appendChild(this.timerEl);

    // Relay calibration progress bar (shown only while holding E on drifting relay)
    this.calibWrap = document.createElement('div');
    this.calibWrap.hidden = true;
    this.calibWrap.style.cssText = [
      'position: fixed',
      'left: 50%',
      'bottom: 92px',
      'transform: translateX(-50%)',
      'width: 260px',
      'padding: 8px 10px',
      'background: rgba(6, 10, 12, 0.9)',
      'border: 1px solid rgba(77, 255, 145, 0.55)',
      'pointer-events: none',
      'z-index: 17',
    ].join(';');

    this.calibLabel = document.createElement('div');
    this.calibLabel.style.cssText = [
      'color: #a8ffd0',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
      'font-size: 11px',
      'letter-spacing: 0.12em',
      'margin-bottom: 5px',
      'text-align: center',
    ].join(';');

    const track = document.createElement('div');
    track.style.cssText = 'width: 100%; height: 6px; background: rgba(255,255,255,0.12);';
    this.calibFill = document.createElement('div');
    this.calibFill.style.cssText = 'width: 0%; height: 100%; background: #4dff91;';
    track.appendChild(this.calibFill);
    this.calibWrap.appendChild(this.calibLabel);
    this.calibWrap.appendChild(track);
    container.appendChild(this.calibWrap);
  }

  public setHudVisible(visible: boolean): void {
    this.batteryEl.hidden = !visible;
  }

  public updateStatus(
    battery: number,
    flashlightOn: boolean,
    crouching: boolean,
    breathSec: number,
    decoyCharges = 3,
  ): void {
    const pct = Math.round(battery);
    const beam = flashlightOn ? 'ON' : 'OFF';
    const post = crouching ? 'CROUCH' : 'STAND';
    this.batteryEl.textContent =
      `DYNAMO ${pct}% [F:${beam} R:CRANK] | CHIMES ${decoyCharges} [Q] | ${post} | BREATH ${breathSec.toFixed(1)}s | [RMB] SCOPE`;
  }

  public updateTimer(seconds: number | null): void {
    if (seconds === null) {
      this.timerEl.hidden = true;
      return;
    }
    this.timerEl.hidden = false;
    const clamped = Math.max(0, Math.ceil(seconds));
    const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
    const ss = String(clamped % 60).padStart(2, '0');
    this.timerEl.textContent = `BREAKER TRIP ${mm}:${ss}`;
  }

  public updateCalibration(label: string | null, progress: number): void {
    if (!label || progress <= 0) {
      this.calibWrap.hidden = true;
      return;
    }
    this.calibWrap.hidden = false;
    this.calibLabel.textContent = `CALIBRATING ${label} — ${Math.round(progress * 100)}%`;
    this.calibFill.style.width = `${Math.min(100, Math.max(0, progress * 100))}%`;
  }

  public renderScope(active: boolean, spikes: readonly ScopeSpike[], elapsed: number): void {
    this.root.hidden = !active;
    this.root.style.display = active ? 'flex' : 'none';
    if (!active) return;

    const ctx = this.ctx;
    const s = this.size;
    const c = s * 0.5;
    const r = s * 0.44;

    ctx.clearRect(0, 0, s, s);

    // Outer phosphor ring
    ctx.strokeStyle = 'rgba(72, 255, 136, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner range rings
    ctx.strokeStyle = 'rgba(72, 255, 136, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(c, c, r * 0.66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, r * 0.34, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshairs
    ctx.beginPath();
    ctx.moveTo(c - r, c);
    ctx.lineTo(c + r, c);
    ctx.moveTo(c, c - r);
    ctx.lineTo(c, c + r);
    ctx.stroke();

    // Center forward heading notch (top of ring)
    ctx.fillStyle = '#5cff95';
    ctx.beginPath();
    ctx.moveTo(c, c - r - 8);
    ctx.lineTo(c - 6, c - r + 2);
    ctx.lineTo(c + 6, c - r + 2);
    ctx.closePath();
    ctx.fill();

    // Animated radial waveform ring + directional emitter spikes
    const bins = 96;
    ctx.strokeStyle = '#6dff9f';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= bins; i += 1) {
      const a = (i / bins) * Math.PI * 2; // 0 at top (-PI/2 canvas offset)
      const canvasAng = a - Math.PI / 2;
      let amp = Math.sin(elapsed * 9 + i * 0.7) * 2.2;

      for (const spike of spikes) {
        let diff = a - spike.relAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        if (spike.id === 'mimic_echo') {
          // Distinct subtle double-spike signature for 4-second mimicry echoes
          const d1 = diff - 0.095;
          const d2 = diff + 0.095;
          const twin =
            Math.exp(-(d1 * d1) / 0.012) * 0.78 +
            Math.exp(-(d2 * d2) / 0.012) * 0.78;
          const tremor = 0.8 + 0.2 * Math.sin(elapsed * 26 + i * 1.7);
          amp += twin * spike.strength * 30 * tremor;
        } else {
          const gaussian = Math.exp(-(diff * diff) / 0.045);
          const tremor = 0.78 + 0.22 * Math.sin(elapsed * 22 + i * 1.4);
          amp += gaussian * spike.strength * 34 * tremor;
        }
      }

      const rr = r * 0.66 + amp;
      const px = c + Math.cos(canvasAng) * rr;
      const py = c + Math.sin(canvasAng) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    // Emitter pips + labels
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.textAlign = 'center';
    for (const spike of spikes) {
      const canvasAng = spike.relAngle - Math.PI / 2;
      const pipR = r * 0.84;
      const px = c + Math.cos(canvasAng) * pipR;
      const py = c + Math.sin(canvasAng) * pipR;
      ctx.fillStyle =
        spike.id === 'mimic_echo'
          ? '#ffd88a'
          : spike.strength > 0.55
            ? '#b6ffce'
            : '#4dff91';
      ctx.beginPath();
      ctx.arc(px, py, 3 + spike.strength * 3, 0, Math.PI * 2);
      ctx.fill();
      if (spike.strength > 0.3) {
        ctx.fillText(spike.label, px, py - 8);
      }
    }

    ctx.fillStyle = 'rgba(130, 255, 174, 0.78)';
    ctx.font = '11px Consolas, monospace';
    ctx.fillText('PARABOLIC GAIN +24dB', c, c + r - 12);
  }

  public dispose(): void {
    this.root.remove();
    this.batteryEl.remove();
    this.timerEl.remove();
    this.calibWrap.remove();
  }
}
