import type * as THREE from 'three/webgpu';
import type { GameRenderer } from './Renderer';

export type QualityTier = 'HIGH' | 'MEDIUM' | 'LOW';

export interface QualityPreset {
  tier: QualityTier;
  /** Base resolution scale relative to devicePixelRatio (capped at 1.5). */
  baseScale: number;
  /** Minimum dynamic resolution scale when frame time exceeds budget. */
  minScale: number;
  shadowsEnabled: boolean;
  /** Keep all lights or trim decorative fill lights on LOW. */
  minimalLights: boolean;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  HIGH: {
    tier: 'HIGH',
    baseScale: 1.0,
    minScale: 0.85,
    shadowsEnabled: true,
    minimalLights: false,
  },
  MEDIUM: {
    tier: 'MEDIUM',
    baseScale: 0.85,
    minScale: 0.65,
    shadowsEnabled: true,
    minimalLights: false,
  },
  LOW: {
    tier: 'LOW',
    baseScale: 0.65,
    minScale: 0.5,
    shadowsEnabled: false,
    minimalLights: true,
  },
};

const TARGET_FRAME_MS = 16.7; // 60 FPS budget
const DRS_HIGH_THRESHOLD_MS = 19.5; // drop scale if frame time exceeds ~51 FPS
const DRS_LOW_THRESHOLD_MS = 13.0; // recover scale if frame time is comfortably under budget

export class QualityManager {
  private tier: QualityTier;
  private currentScale: number;
  private avgFrameMs = 16.6;
  private cooldownSec = 0;

  constructor(initialTier: QualityTier = 'HIGH') {
    this.tier = initialTier;
    this.currentScale = QUALITY_PRESETS[initialTier].baseScale;
  }

  public getTier(): QualityTier {
    return this.tier;
  }

  public getCurrentScale(): number {
    return this.currentScale;
  }

  public setTier(
    tier: QualityTier,
    gameRenderer: GameRenderer,
    scene: THREE.Scene,
  ): void {
    this.tier = tier;
    const preset = QUALITY_PRESETS[tier];
    this.currentScale = preset.baseScale;
    this.avgFrameMs = TARGET_FRAME_MS;
    this.cooldownSec = 1.0;

    this.applyRendererSettings(gameRenderer, preset, scene);
  }

  /**
   * Call once per rendered frame with raw frame delta in seconds.
   * Adjusts dynamic resolution scaling (DRS) smoothly without jitter.
   */
  public updateDrs(dtSec: number, gameRenderer: GameRenderer): void {
    if (dtSec <= 0 || dtSec > 0.25) return;

    const frameMs = dtSec * 1000;
    this.avgFrameMs = this.avgFrameMs * 0.9 + frameMs * 0.1;

    if (this.cooldownSec > 0) {
      this.cooldownSec -= dtSec;
      return;
    }

    const preset = QUALITY_PRESETS[this.tier];
    let nextScale = this.currentScale;

    if (this.avgFrameMs > DRS_HIGH_THRESHOLD_MS && this.currentScale > preset.minScale) {
      nextScale = Math.max(preset.minScale, Number((this.currentScale - 0.05).toFixed(2)));
    } else if (this.avgFrameMs < DRS_LOW_THRESHOLD_MS && this.currentScale < preset.baseScale) {
      nextScale = Math.min(preset.baseScale, Number((this.currentScale + 0.05).toFixed(2)));
    }

    if (nextScale !== this.currentScale) {
      this.currentScale = nextScale;
      this.cooldownSec = 1.5;
      gameRenderer.setResolutionScale(this.currentScale);
    }
  }

  private applyRendererSettings(
    gameRenderer: GameRenderer,
    preset: QualityPreset,
    scene: THREE.Scene,
  ): void {
    gameRenderer.setResolutionScale(this.currentScale);
    gameRenderer.setShadowsEnabled(preset.shadowsEnabled);

    scene.traverse((obj) => {
      if (obj.userData && obj.userData.optionalFillLight === true) {
        obj.visible = !preset.minimalLights;
      }
      if (obj.userData && obj.userData.optionalVfx === true) {
        obj.visible = preset.tier !== 'LOW';
      }
    });

    if (typeof document !== 'undefined') {
      const postFxEl = document.getElementById('qh-postfx-overlay');
      if (postFxEl) {
        postFxEl.hidden = preset.tier === 'LOW';
        postFxEl.dataset.tier = preset.tier;
      }
    }
  }
}
