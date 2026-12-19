import type { QualityTier } from '../render/QualityManager';

export type KeybindAction =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'crouch'
  | 'interact'
  | 'flashlight'
  | 'decoy';

export type Keybinds = Record<KeybindAction, string>;

export const DEFAULT_KEYBINDS: Keybinds = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  crouch: 'KeyC',
  interact: 'KeyE',
  flashlight: 'KeyF',
  decoy: 'KeyQ',
};

export interface PlayerSettings {
  fov: number;
  headBob: boolean;
  motionVignette: boolean;
  masterVolume: number;
  ambienceVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  closedCaptions: boolean;
  qualityTier: QualityTier;
  keybinds: Keybinds;
}

export const DEFAULT_SETTINGS: PlayerSettings = {
  fov: 75,
  headBob: true,
  motionVignette: false,
  masterVolume: 0.7,
  ambienceVolume: 0.8,
  sfxVolume: 0.85,
  voiceVolume: 0.9,
  closedCaptions: true,
  qualityTier: 'HIGH',
  keybinds: { ...DEFAULT_KEYBINDS },
};

const DB_NAME = 'quiet_hours_db';
const DB_VERSION = 1;
const STORE_NAME = 'settings';
const SETTINGS_KEY = 'player';

function sanitizeVolume(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.min(1, Math.max(0, Number(val.toFixed(2))))
    : fallback;
}

function sanitizeKeybinds(raw: Partial<Keybinds> | undefined): Keybinds {
  const result: Keybinds = { ...DEFAULT_KEYBINDS };
  if (!raw || typeof raw !== 'object') return result;
  for (const action of Object.keys(DEFAULT_KEYBINDS) as KeybindAction[]) {
    const code = raw[action];
    if (typeof code === 'string' && code.length > 0) {
      result[action] = code;
    }
  }
  return result;
}

function sanitizeSettings(raw: Partial<PlayerSettings> | undefined): PlayerSettings {
  const fov = typeof raw?.fov === 'number' && Number.isFinite(raw.fov)
    ? Math.min(95, Math.max(65, Math.round(raw.fov)))
    : DEFAULT_SETTINGS.fov;
  const masterVolume = sanitizeVolume(raw?.masterVolume, DEFAULT_SETTINGS.masterVolume);
  const ambienceVolume = sanitizeVolume(raw?.ambienceVolume, DEFAULT_SETTINGS.ambienceVolume);
  const sfxVolume = sanitizeVolume(raw?.sfxVolume, DEFAULT_SETTINGS.sfxVolume);
  const voiceVolume = sanitizeVolume(raw?.voiceVolume, DEFAULT_SETTINGS.voiceVolume);
  const headBob = typeof raw?.headBob === 'boolean' ? raw.headBob : DEFAULT_SETTINGS.headBob;
  const motionVignette = typeof raw?.motionVignette === 'boolean'
    ? raw.motionVignette
    : DEFAULT_SETTINGS.motionVignette;
  const closedCaptions = typeof raw?.closedCaptions === 'boolean'
    ? raw.closedCaptions
    : DEFAULT_SETTINGS.closedCaptions;
  const qualityTier: QualityTier =
    raw?.qualityTier === 'HIGH' || raw?.qualityTier === 'MEDIUM' || raw?.qualityTier === 'LOW'
      ? raw.qualityTier
      : DEFAULT_SETTINGS.qualityTier;
  const keybinds = sanitizeKeybinds(raw?.keybinds);

  return {
    fov,
    headBob,
    motionVignette,
    masterVolume,
    ambienceVolume,
    sfxVolume,
    voiceVolume,
    closedCaptions,
    qualityTier,
    keybinds,
  };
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
