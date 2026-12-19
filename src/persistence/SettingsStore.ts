import type { QualityTier } from '../render/QualityManager';

export interface PlayerSettings {
  fov: number;
  headBob: boolean;
  masterVolume: number;
  closedCaptions: boolean;
  qualityTier: QualityTier;
}

export const DEFAULT_SETTINGS: PlayerSettings = {
  fov: 75,
  headBob: true,
  masterVolume: 0.7,
  closedCaptions: true,
  qualityTier: 'HIGH',
};

const DB_NAME = 'quiet_hours_db';
const DB_VERSION = 1;
const STORE_NAME = 'settings';
const SETTINGS_KEY = 'player';

function sanitizeSettings(raw: Partial<PlayerSettings> | undefined): PlayerSettings {
  const fov = typeof raw?.fov === 'number' && Number.isFinite(raw.fov)
    ? Math.min(95, Math.max(65, Math.round(raw.fov)))
    : DEFAULT_SETTINGS.fov;
  const masterVolume = typeof raw?.masterVolume === 'number' && Number.isFinite(raw.masterVolume)
    ? Math.min(1, Math.max(0, Number(raw.masterVolume.toFixed(2))))
    : DEFAULT_SETTINGS.masterVolume;
  const headBob = typeof raw?.headBob === 'boolean' ? raw.headBob : DEFAULT_SETTINGS.headBob;
  const closedCaptions = typeof raw?.closedCaptions === 'boolean'
    ? raw.closedCaptions
    : DEFAULT_SETTINGS.closedCaptions;
  const qualityTier: QualityTier =
    raw?.qualityTier === 'HIGH' || raw?.qualityTier === 'MEDIUM' || raw?.qualityTier === 'LOW'
      ? raw.qualityTier
      : DEFAULT_SETTINGS.qualityTier;

  return { fov, headBob, masterVolume, closedCaptions, qualityTier };
}

export class SettingsStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private cache: PlayerSettings = { ...DEFAULT_SETTINGS };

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

        request.onsuccess = () => {
          resolve(request.result);
        };

        request.onerror = () => {
          resolve(null);
        };

        request.onblocked = () => {
          resolve(null);
        };
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  public async load(): Promise<PlayerSettings> {
    const db = await this.openDatabase();
    if (!db) {
      return { ...this.cache };
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(SETTINGS_KEY);

        req.onsuccess = () => {
          this.cache = sanitizeSettings(req.result as Partial<PlayerSettings> | undefined);
          resolve({ ...this.cache });
        };

        req.onerror = () => {
          resolve({ ...this.cache });
        };
      } catch {
        resolve({ ...this.cache });
      }
    });
  }

  public async save(settings: Partial<PlayerSettings>): Promise<PlayerSettings> {
    this.cache = sanitizeSettings({ ...this.cache, ...settings });
    const db = await this.openDatabase();
    if (!db) {
      return { ...this.cache };
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put({ ...this.cache }, SETTINGS_KEY);

        tx.oncomplete = () => {
          resolve({ ...this.cache });
        };

        tx.onerror = () => {
          resolve({ ...this.cache });
        };
      } catch {
        resolve({ ...this.cache });
      }
    });
  }

  public getCurrent(): PlayerSettings {
    return { ...this.cache };
  }
}
