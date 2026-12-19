export type NoiseEventType =
  | 'footstep'
  | 'sprint'
  | 'crank'
  | 'relay'
  | 'gasp'
  | 'door'
  | 'decoy';

export interface NoiseEvent {
  id: number;
  position: [number, number, number];
  radius: number;
  type: NoiseEventType;
  timestamp: number;
}

export type RelayState = 'nominal' | 'drifting' | 'calibrating';

export interface RelayEvent {
  relayId: string;
  state: RelayState;
}

export type Listener<T> = (payload: T) => void;

export class EventBus {
  private nextNoiseId = 1;
  private readonly noiseListeners = new Set<Listener<NoiseEvent>>();
  private readonly relayListeners = new Set<Listener<RelayEvent>>();

  public onNoise(listener: Listener<NoiseEvent>): () => void {
    this.noiseListeners.add(listener);
    return () => {
      this.noiseListeners.delete(listener);
    };
  }

  public emitNoise(
    position: [number, number, number],
    radius: number,
    type: NoiseEventType,
    timestamp = performance.now(),
  ): NoiseEvent {
    const event: NoiseEvent = {
      id: this.nextNoiseId++,
      position,
      radius,
      type,
      timestamp,
    };
    for (const listener of this.noiseListeners) {
      listener(event);
    }
    return event;
  }

  public onRelay(listener: Listener<RelayEvent>): () => void {
    this.relayListeners.add(listener);
    return () => {
      this.relayListeners.delete(listener);
    };
  }

  public emitRelay(relayId: string, state: RelayState): RelayEvent {
    const event: RelayEvent = { relayId, state };
    for (const listener of this.relayListeners) {
      listener(event);
    }
    return event;
  }

  public clear(): void {
    this.noiseListeners.clear();
    this.relayListeners.clear();
  }
}

export const gameEvents = new EventBus();
