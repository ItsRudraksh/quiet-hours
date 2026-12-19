import type { RelayId } from '../level/FloorFourCorridor';

export type ShiftPhase =
  | 'cold_open'
  | 'hour_00' // RELAY 4B
  | 'hour_01' // RELAY 4A
  | 'hour_02' // RELAY 4C
  | 'hour_03' // RELAY 4D
  | 'betrayal_return' // 04:00 objective: return to Basement Booth
  | 'betrayal_booth'  // 04:00 inside darkened booth playing Tape Log #3
  | 'climax_4b'       // 04:30 Unit 4B unsealed, RELAY 4B-CORE
  | 'dawn_lobby'      // 05:00 Ground-Floor Lobby
  | 'ending_complete';

export interface ShiftHourConfig {
  readonly clockLabel: string;
  readonly objective: string;
  readonly targetRelay: RelayId | null;
  readonly checkpointHour: number | null;
}

const PHASE_CONFIG: Record<ShiftPhase, ShiftHourConfig> = {
  cold_open: {
    clockLabel: '23:45',
    objective: 'LOG SHIFT CHECK-IN AT TAPE DECK',
    targetRelay: null,
    checkpointHour: null,
  },
  hour_00: {
    clockLabel: '00:00',
    objective: 'CALIBRATE DRIFTING RELAY 4B',
    targetRelay: 'RELAY 4B',
    checkpointHour: 0,
  },
  hour_01: {
    clockLabel: '01:00',
    objective: 'CALIBRATE DRIFTING RELAY 4A (LEG B)',
    targetRelay: 'RELAY 4A',
    checkpointHour: 1,
  },
  hour_02: {
    clockLabel: '02:00',
    objective: 'CALIBRATE RELAY 4C (APARTMENT 4C)',
    targetRelay: 'RELAY 4C',
    checkpointHour: 2,
  },
  hour_03: {
    clockLabel: '03:00',
    objective: 'CALIBRATE RELAY 4D (APARTMENT 4D)',
    targetRelay: 'RELAY 4D',
    checkpointHour: 3,
  },
  betrayal_return: {
    clockLabel: '04:00',
    objective: 'RETURN TO BASEMENT BOOTH VIA STAIRWELL',
    targetRelay: null,
    checkpointHour: 4,
  },
  betrayal_booth: {
    clockLabel: '04:00',
    objective: 'LISTEN TO TAPE DECK — RETURN TO FLOOR 4',
    targetRelay: null,
    checkpointHour: 4,
  },
  climax_4b: {
    clockLabel: '04:30',
    objective: 'UNIT 4B UNSEALED — CALIBRATE RELAY 4B-CORE',
    targetRelay: 'RELAY 4B-CORE',
    checkpointHour: 4,
  },
  dawn_lobby: {
    clockLabel: '05:00',
    objective: 'STAMP CLEARANCE CLIPBOARD AT LOBBY DESK',
    targetRelay: null,
    checkpointHour: null,
  },
  ending_complete: {
    clockLabel: '05:00',
    objective: 'SHIFT COMPLETE',
    targetRelay: null,
    checkpointHour: null,
  },
};

/**
 * Orchestrates the 5-hour shift narrative (23:45 -> 05:00), Standard Mode
 * IndexedDB hour checkpoints, and Ironman Mode permadeath tracking.
 */
export class ShiftProgression {
  private readonly hudEl: HTMLDivElement;
  private phase: ShiftPhase = 'cold_open';
  private ironman = false;
  private visible = false;

  constructor(container: HTMLElement) {
    this.hudEl = document.createElement('div');
    this.hudEl.id = 'qh-shift-hud';
    this.hudEl.hidden = true;
    this.hudEl.style.cssText = [
      'position: fixed',
      'left: 18px',
      'top: 18px',
      'padding: 7px 14px',
      'background: rgba(6, 9, 12, 0.84)',
      'border: 1px solid rgba(255, 168, 72, 0.38)',
      'color: #ffd6a1',
      'font-family: ui-monospace, "Cascadia Mono", Consolas, monospace',
      'font-size: 12px',
      'letter-spacing: 0.1em',
      'pointer-events: none',
      'z-index: 16',
    ].join(';');
    container.appendChild(this.hudEl);
  }

  public setIronman(ironman: boolean): void {
    this.ironman = ironman;
    this.renderHud();
  }

  public isIronman(): boolean {
    return this.ironman;
  }

  public getPhase(): ShiftPhase {
    return this.phase;
  }

  public getConfig(): ShiftHourConfig {
    return PHASE_CONFIG[this.phase];
  }

  public setPhase(phase: ShiftPhase): void {
    this.phase = phase;
    this.renderHud();
  }

  public setHudVisible(visible: boolean): void {
    this.visible = visible;
    this.hudEl.hidden = !visible;
    if (visible) this.renderHud();
  }

  public getPhaseForCheckpointHour(hour: number): ShiftPhase {
    if (hour >= 4) return 'betrayal_return';
    if (hour === 3) return 'hour_03';
    if (hour === 2) return 'hour_02';
    if (hour === 1) return 'hour_01';
    return 'hour_00';
  }

  public advanceAfterRelay(calibratedRelay: RelayId): ShiftPhase {
    if (this.phase === 'hour_00' && calibratedRelay === 'RELAY 4B') {
      this.setPhase('hour_01');
    } else if (this.phase === 'hour_01' && calibratedRelay === 'RELAY 4A') {
      this.setPhase('hour_02');
    } else if (this.phase === 'hour_02' && calibratedRelay === 'RELAY 4C') {
      this.setPhase('hour_03');
    } else if (this.phase === 'hour_03' && calibratedRelay === 'RELAY 4D') {
      this.setPhase('betrayal_return');
    } else if (this.phase === 'climax_4b' && calibratedRelay === 'RELAY 4B-CORE') {
      this.setPhase('dawn_lobby');
    }
    return this.phase;
  }

  private renderHud(): void {
    if (!this.visible) return;
    const cfg = PHASE_CONFIG[this.phase];
    const modeTag = this.ironman ? ' [IRONMAN]' : '';
    this.hudEl.textContent = `${cfg.clockLabel}${modeTag} // ${cfg.objective}`;
  }

  public dispose(): void {
    this.hudEl.remove();
  }
}
