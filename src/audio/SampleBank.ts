/// <reference types="vite/client" />

export type SampleKey =
  | 'rain_concrete'
  | 'footsteps_concrete'
  | 'door_creak_handle'
  | 'door_knock_glass'
  | 'door_knock_metal'
  | 'tape_deck_play'
  | 'tape_rewind_voice'
  | 'stalker_breathing'
  | 'vo_checkin'
  | 'vo_tape1'
  | 'vo_tape2'
  | 'vo_tape3_betrayal'
  | 'vo_911_plea';

const SAMPLE_KEYS: readonly SampleKey[] = [
  'rain_concrete',
  'footsteps_concrete',
  'door_creak_handle',
  'door_knock_glass',
  'door_knock_metal',
  'tape_deck_play',
  'tape_rewind_voice',
  'stalker_breathing',
  'vo_checkin',
  'vo_tape1',
  'vo_tape2',
  'vo_tape3_betrayal',
  'vo_911_plea',
];

export class SampleBank {
  private readonly buffers = new Map<SampleKey, AudioBuffer>();
  private loadingPromise: Promise<void> | null = null;
  private loadedContext: AudioContext | null = null;

  public preload(ctx: AudioContext): Promise<void> {
    if (this.loadingPromise && this.loadedContext === ctx) {
      return this.loadingPromise;
    }

    this.loadedContext = ctx;
    const base = (import.meta.env.BASE_URL ?? './').replace(/\/?$/, '/');

    this.loadingPromise = Promise.allSettled(
      SAMPLE_KEYS.map(async (key) => {
        try {
          const url = `${base}assets/audio/${key}.ogg`;
          const response = await fetch(url);
          if (!response.ok) return;
          const arrayBuffer = await response.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arrayBuffer);
          this.buffers.set(key, decoded);
        } catch {
          // Graceful fallback to procedural synth when offline or in headless tests
        }
      }),
    ).then(() => undefined);

    return this.loadingPromise;
  }

  public get(key: SampleKey): AudioBuffer | null {
    return this.buffers.get(key) ?? null;
  }

  public dispose(): void {
    this.buffers.clear();
    this.loadingPromise = null;
    this.loadedContext = null;
  }
}
