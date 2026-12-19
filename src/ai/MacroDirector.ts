import type { GridPoint } from './NavGrid';

export type SectorId =
  | 'STAIRWELL'
  | 'LEG_A_SOUTH'
  | 'APT_4A'
  | 'LEG_A_NORTH'
  | 'LEG_B_WEST'
  | 'APT_4C'
  | 'LEG_B_EAST'
  | 'APT_4D';

export type DirectorDirective =
  | 'STALK_ADJACENT'
  | 'INVESTIGATE_SECTOR'
  | 'MIMIC_LURE'
  | 'BACKSTAGE_RETREAT';

export interface DirectorHint {
  readonly directive: DirectorDirective;
  readonly targetSector: SectorId;
  readonly targetCenter: GridPoint;
  readonly retreatRemainingSec: number;
}

export interface DirectorInput {
  dt: number;
  playerPos: GridPoint;
  stalkerPos: GridPoint;
  stalkerSeesPlayer: boolean;
  stalkerHunting: boolean;
  stalkerInvestigating: boolean;
  flashlightOn: boolean;
  cranking: boolean;
  driftingRelays: number;
  playerHidingInDark: boolean;
}

interface SectorDef {
  id: SectorId;
  center: GridPoint;
  adjacent: readonly SectorId[];
}

const SECTORS: Record<SectorId, SectorDef> = {
  STAIRWELL: {
    id: 'STAIRWELL',
    center: { x: 0, z: 1.4 },
    adjacent: ['LEG_A_SOUTH'],
  },
  LEG_A_SOUTH: {
    id: 'LEG_A_SOUTH',
    center: { x: 0, z: -4.2 },
    adjacent: ['STAIRWELL', 'APT_4A', 'LEG_A_NORTH'],
  },
  APT_4A: {
    id: 'APT_4A',
    center: { x: -3.2, z: -6.5 },
    adjacent: ['LEG_A_SOUTH', 'LEG_A_NORTH'],
  },
  LEG_A_NORTH: {
    id: 'LEG_A_NORTH',
    center: { x: 0, z: -12.0 },
    adjacent: ['LEG_A_SOUTH', 'APT_4A', 'LEG_B_WEST'],
  },
  LEG_B_WEST: {
    id: 'LEG_B_WEST',
    center: { x: 4.5, z: -14.8 },
    adjacent: ['LEG_A_NORTH', 'APT_4C', 'LEG_B_EAST'],
  },
  APT_4C: {
    id: 'APT_4C',
    center: { x: 5.2, z: -12.4 },
    adjacent: ['LEG_B_WEST', 'LEG_B_EAST'],
  },
  LEG_B_EAST: {
    id: 'LEG_B_EAST',
    center: { x: 10.8, z: -14.8 },
    adjacent: ['LEG_B_WEST', 'APT_4C', 'APT_4D'],
  },
  APT_4D: {
    id: 'APT_4D',
    center: { x: 15.2, z: -14.8 },
    adjacent: ['LEG_B_EAST'],
  },
};

function classifySector(pos: GridPoint): SectorId {
  if (pos.x < -1.3 && pos.z > -9.2 && pos.z < -4.0) return 'APT_4A';
  if (pos.x > 13.3) return 'APT_4D';
  if (pos.x >= 3.2 && pos.x <= 7.6 && pos.z > -13.5 && pos.z < -10.8) return 'APT_4C';
  if (pos.z >= -0.3) return 'STAIRWELL';
  if (pos.z >= -9.0 && pos.x <= 1.5) return 'LEG_A_SOUTH';
  if (pos.x <= 1.5) return 'LEG_A_NORTH';
  if (pos.x <= 7.8) return 'LEG_B_WEST';
  return 'LEG_B_EAST';
}

/**
 * Alien: Isolation-style Macro AI Pacing Director.
 * Tracks continuous `menace` (0..1) and emits high-level sector hints to the
 * Micro Stalker AI without ever leaking exact player coordinates.
 */
export class MacroDirector {
  private menace = 0.14;
  private menacePeak = 0.14;
  private highMenaceSec = 0;
  private retreatTimerSec = 0;
  private hintCooldownSec = 0;
  private closeThreatMemorySec = 0;
  private hidingEscapeSec = 0;
  private cycleStep = 0;

  private currentHint: DirectorHint = {
    directive: 'STALK_ADJACENT',
    targetSector: 'LEG_B_EAST',
    targetCenter: { ...SECTORS.LEG_B_EAST.center },
    retreatRemainingSec: 0,
  };

  public reset(): void {
    this.menace = 0.14;
    this.menacePeak = 0.14;
    this.highMenaceSec = 0;
    this.retreatTimerSec = 0;
    this.hintCooldownSec = 6.5;
    this.closeThreatMemorySec = 0;
    this.hidingEscapeSec = 0;
    this.cycleStep = 0;
    this.currentHint = {
      directive: 'STALK_ADJACENT',
      targetSector: 'LEG_B_EAST',
      targetCenter: { ...SECTORS.LEG_B_EAST.center },
      retreatRemainingSec: 0,
    };
  }

  public getMenace(): number {
    return this.menace;
  }

  public getMenacePeak(): number {
    return this.menacePeak;
  }

  public getCurrentHint(): DirectorHint {
    return this.currentHint;
  }

  private triggerRetreat(playerSector: SectorId, durationSec: number): void {
    this.retreatTimerSec = durationSec;
    this.highMenaceSec = 0;
    this.closeThreatMemorySec = 0;
    this.hidingEscapeSec = 0;

    // Pick backstage anchor farthest from player's current sector
    const dStair = Math.hypot(
      SECTORS[playerSector].center.x - SECTORS.STAIRWELL.center.x,
      SECTORS[playerSector].center.z - SECTORS.STAIRWELL.center.z,
    );
    const dEast = Math.hypot(
      SECTORS[playerSector].center.x - SECTORS.LEG_B_EAST.center.x,
      SECTORS[playerSector].center.z - SECTORS.LEG_B_EAST.center.z,
    );
    const backstageSector: SectorId = dEast >= dStair ? 'LEG_B_EAST' : 'STAIRWELL';

    this.currentHint = {
      directive: 'BACKSTAGE_RETREAT',
      targetSector: backstageSector,
      targetCenter: { ...SECTORS[backstageSector].center },
      retreatRemainingSec: this.retreatTimerSec,
    };
  }

  public update(input: DirectorInput): DirectorHint {
    const { dt } = input;
    const playerSector = classifySector(input.playerPos);
    const dist = Math.hypot(
      input.playerPos.x - input.stalkerPos.x,
      input.playerPos.z - input.stalkerPos.z,
    );

    // 1. Continuous menace calculation (0.0 .. 1.0)
    if (this.retreatTimerSec > 0) {
      this.retreatTimerSec = Math.max(0, this.retreatTimerSec - dt);
      // Tension-release bleed-down toward quiet dread baseline
      const target = 0.14;
      this.menace += (target - this.menace) * Math.min(1, dt * 0.22);
      this.currentHint = {
        ...this.currentHint,
        retreatRemainingSec: this.retreatTimerSec,
      };
      if (this.retreatTimerSec <= 0) {
        this.hintCooldownSec = 0;
      }
      return this.currentHint;
    }

    const proximityTerm = Math.max(0, 1 - dist / 18) * 0.45;
    const losTerm = input.stalkerSeesPlayer ? 0.36 : 0;
    const huntTerm = input.stalkerHunting ? 0.18 : 0;
    const lightNoiseTerm = (input.flashlightOn ? 0.08 : 0) + (input.cranking ? 0.16 : 0);
    const relayTerm = Math.min(0.16, input.driftingRelays * 0.1);

    const targetMenace = Math.min(
      1,
      0.08 + proximityTerm + losTerm + huntTerm + lightNoiseTerm + relayTerm,
    );

    const rate = targetMenace > this.menace ? 0.55 : 0.14;
    this.menace = Math.max(0, Math.min(1, this.menace + (targetMenace - this.menace) * Math.min(1, dt * rate)));
    if (this.menace > this.menacePeak) {
      this.menacePeak = this.menace;
    }

    // 2. Forced tension-release bleed-down checks
    if (this.menace >= 0.9) {
      this.highMenaceSec += dt;
      if (this.highMenaceSec >= 16.0) {
        // Force BACKSTAGE_RETREAT for 28s (within 25-35s window)
        this.triggerRetreat(playerSector, 28.0);
        return this.currentHint;
      }
    } else {
      this.highMenaceSec = Math.max(0, this.highMenaceSec - dt * 0.5);
    }

    // Close hiding escape detection
    if (dist < 5.5 && (input.stalkerHunting || input.stalkerInvestigating)) {
      this.closeThreatMemorySec = 6.0;
    } else {
      this.closeThreatMemorySec = Math.max(0, this.closeThreatMemorySec - dt);
    }

    if (
      this.closeThreatMemorySec > 0 &&
      input.playerHidingInDark &&
      !input.stalkerSeesPlayer &&
      !input.stalkerHunting
    ) {
      this.hidingEscapeSec += dt;
      if (this.hidingEscapeSec >= 2.2) {
        this.triggerRetreat(playerSector, 26.0);
        return this.currentHint;
      }
    } else {
      this.hidingEscapeSec = 0;
    }

    // 3. Emit high-level sector hints without leaking exact player coordinates
    this.hintCooldownSec -= dt;
    if (this.hintCooldownSec <= 0) {
      this.hintCooldownSec = 6.5;
      this.cycleStep = (this.cycleStep + 1) % 4;

      const adj = SECTORS[playerSector].adjacent;
      const pickedAdj = adj[this.cycleStep % adj.length];

      let directive: DirectorDirective = 'STALK_ADJACENT';
      let targetSector: SectorId = pickedAdj;

      if (this.cycleStep === 2 && this.menace >= 0.25) {
        directive = 'MIMIC_LURE';
        targetSector = pickedAdj;
      } else if (input.driftingRelays > 0 && this.cycleStep === 1) {
        directive = 'INVESTIGATE_SECTOR';
        targetSector = pickedAdj;
      } else if (this.menace < 0.22 && this.cycleStep === 3) {
        directive = 'INVESTIGATE_SECTOR';
        targetSector = pickedAdj;
      }

      this.currentHint = {
        directive,
        targetSector,
        targetCenter: { ...SECTORS[targetSector].center },
        retreatRemainingSec: 0,
      };
    }

    return this.currentHint;
  }
}
