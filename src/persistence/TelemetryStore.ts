export interface DeathCoordinate {
  x: number;
  z: number;
  cause: 'stalker' | 'breaker';
  timestamp: string;
}

export interface RunTelemetry {
  time_to_first_quit_sec: number | null;
  death_coordinates: DeathCoordinate[];
  menace_peak: number;
  relays_calibrated: number;
  fps_p05: number;
}

const DB_NAME = 'quiet_hours_db';
const DB_VERSION = 1;
const STORE_NAME = 'settings';
const TELEMETRY_KEY = 'telemetry';

const DEFAULT_TELEMETRY: RunTelemetry = {
  time_to_first_quit_sec: null,
  death_coordinates: [],
  menace_peak: 0,
  relays_calibrated: 0,
  fps_p05: 0,
};

function sanitizeTelemetry(raw: Partial<RunTelemetry> | undefined): RunTelemetry {
  const time_to_first_quit_sec =
    typeof raw?.time_to_first_quit_sec === 'number' && Number.isFinite(raw.time_to_first_quit_sec)
      ? Math.max(0, Number(raw.time_to_first_quit_sec.toFixed(2)))
      : null;

  const death_coordinates: DeathCoordinate[] = Array.isArray(raw?.death_coordinates)
    ? raw.death_coordinates.slice(-50).map((d) => ({
        x: typeof d?.x === 'number' ? Number(d.x.toFixed(2)) : 0,
        z: typeof d?.z === 'number' ? Number(d.z.toFixed(2)) : 0,
        cause: d?.cause === 'breaker' ? 'breaker' : 'stalker',
        timestamp: typeof d?.timestamp === 'string' ? d.timestamp : new Date().toISOString(),
      }))
    : [];

  const menace_peak =
    typeof raw?.menace_peak === 'number' && Number.isFinite(raw.menace_peak)
      ? Math.min(1, Math.max(0, Number(raw.menace_peak.toFixed(3))))
      : 0;

  const relays_calibrated =
    typeof raw?.relays_calibrated === 'number' && Number.isFinite(raw.relays_calibrated)
      ? Math.max(0, Math.floor(raw.relays_calibrated))
      : 0;

  const fps_p05 =
    typeof raw?.fps_p05 === 'number' && Number.isFinite(raw.fps_p05)
      ? Math.max(0, Number(raw.fps_p05.toFixed(1)))
      : 0;

  return {
    time_to_first_quit_sec,
    death_coordinates,
    menace_peak,
    relays_calibrated,
    fps_p05,
  };
}

/**
 * Privacy-safe local run telemetry persisted in IndexedDB (`quiet_hours_db`).
 */
export class TelemetryStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private data: RunTelemetry = { ...DEFAULT_TELEMETRY, death_coordinates: [] };
  private readonly fpsSamples: number[] = [];

  private openDatabase(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;

    if (typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  public async load(): Promise<RunTelemetry> {
    const db = await this.openDatabase();
    if (!db) return this.getSnapshot();

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(TELEMETRY_KEY);

        req.onsuccess = () => {
          this.data = sanitizeTelemetry(req.result as Partial<RunTelemetry> | undefined);
          resolve(this.getSnapshot());
        };
        req.onerror = () => resolve(this.getSnapshot());
      } catch {
        resolve(this.getSnapshot());
      }
    });
  }

  public async save(): Promise<RunTelemetry> {
    const db = await this.openDatabase();
    const snapshot = this.getSnapshot();
    if (!db) return snapshot;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(snapshot, TELEMETRY_KEY);
        tx.oncomplete = () => resolve(snapshot);
        tx.onerror = () => resolve(snapshot);
      } catch {
        resolve(snapshot);
      }
    });
  }

  public recordFpsSample(fps: number): void {
    if (!Number.isFinite(fps) || fps <= 0) return;
    this.fpsSamples.push(fps);
    if (this.fpsSamples.length > 600) {
      this.fpsSamples.shift();
    }
    const sorted = [...this.fpsSamples].sort((a, b) => a - b);
    const idx = Math.max(0, Math.floor(sorted.length * 0.05));
    this.data.fps_p05 = Number(sorted[idx].toFixed(1));
  }

  public recordMenace(menace: number): void {
    if (menace > this.data.menace_peak) {
      this.data.menace_peak = Number(Math.min(1, menace).toFixed(3));
    }
  }

  public recordRelayCalibrated(): void {
    this.data.relays_calibrated += 1;
    void this.save();
  }

  public recordDeath(x: number, z: number, cause: 'stalker' | 'breaker'): void {
    this.data.death_coordinates.push({
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      cause,
      timestamp: new Date().toISOString(),
    });
    if (this.data.death_coordinates.length > 50) {
      this.data.death_coordinates.shift();
    }
    void this.save();
  }

  public markFirstQuit(elapsedRunSec: number): void {
    if (this.data.time_to_first_quit_sec === null && elapsedRunSec > 0) {
      this.data.time_to_first_quit_sec = Number(elapsedRunSec.toFixed(2));
      void this.save();
    }
  }

  public getSnapshot(): RunTelemetry {
    return {
      ...this.data,
      death_coordinates: this.data.death_coordinates.map((d) => ({ ...d })),
    };
  }

  public exportJson(): string {
    return JSON.stringify(this.getSnapshot(), null, 2);
  }
}
