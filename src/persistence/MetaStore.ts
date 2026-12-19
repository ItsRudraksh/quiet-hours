export interface MetaState {
  ending_witnessed: boolean;
  shift_count: number;
  last_shift_iso: string;
  checkpoint_hour: number | null;
}

const DB_NAME = 'quiet_hours_db';
const DB_VERSION = 1;
const STORE_NAME = 'settings';
const META_KEY = 'meta';

const DEFAULT_META: MetaState = {
  ending_witnessed: false,
  shift_count: 0,
  last_shift_iso: '',
  checkpoint_hour: null,
};

function sanitizeMeta(raw: Partial<MetaState> | undefined): MetaState {
  const ending_witnessed =
    typeof raw?.ending_witnessed === 'boolean' ? raw.ending_witnessed : false;
  const shift_count =
    typeof raw?.shift_count === 'number' && Number.isFinite(raw.shift_count)
      ? Math.max(0, Math.floor(raw.shift_count))
      : 0;
  const last_shift_iso =
    typeof raw?.last_shift_iso === 'string' ? raw.last_shift_iso : '';
  const checkpoint_hour =
    typeof raw?.checkpoint_hour === 'number' &&
    Number.isFinite(raw.checkpoint_hour) &&
    raw.checkpoint_hour >= 0 &&
    raw.checkpoint_hour <= 5
      ? Math.floor(raw.checkpoint_hour)
      : null;

  return {
    ending_witnessed,
    shift_count,
    last_shift_iso,
    checkpoint_hour,
  };
}

/**
 * Non-destructive IndexedDB meta-persistence (`quiet_hours_db`).
 * Tracks whether the 05:00 Dawn Lobby ending has been witnessed, shift count,
 * prior shift timestamp, and Standard Mode hour auto-checkpoints.
 */
export class MetaStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private data: MetaState = { ...DEFAULT_META };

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

  public async load(): Promise<MetaState> {
    const db = await this.openDatabase();
    if (!db) return this.getSnapshot();

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(META_KEY);

        req.onsuccess = () => {
          this.data = sanitizeMeta(req.result as Partial<MetaState> | undefined);
          resolve(this.getSnapshot());
        };
        req.onerror = () => resolve(this.getSnapshot());
      } catch {
        resolve(this.getSnapshot());
      }
    });
  }

  public async save(patch?: Partial<MetaState>): Promise<MetaState> {
    if (patch) {
      this.data = sanitizeMeta({ ...this.data, ...patch });
    }
    const db = await this.openDatabase();
    const snapshot = this.getSnapshot();
    if (!db) return snapshot;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(snapshot, META_KEY);
        tx.oncomplete = () => resolve(snapshot);
        tx.onerror = () => resolve(snapshot);
      } catch {
        resolve(snapshot);
      }
    });
  }

  public async recordShiftEnding(): Promise<MetaState> {
    return this.save({
      ending_witnessed: true,
      shift_count: this.data.shift_count + 1,
      last_shift_iso: new Date().toISOString(),
      checkpoint_hour: null,
    });
  }

  public async saveCheckpoint(hour: number): Promise<void> {
    await this.save({ checkpoint_hour: hour });
  }

  public async clearCheckpoint(): Promise<void> {
    await this.save({ checkpoint_hour: null });
  }

  public getSnapshot(): MetaState {
    return { ...this.data };
  }

  /**
   * Non-destructive in-app meta effects on reload after witnessing the 05:00 ending.
   * Strictly updates document.title and the tab favicon via dynamic canvas.
   */
  public applyPostEndingEffects(): void {
    if (!this.data.ending_witnessed) return;

    document.title = 'UNIT 4B — STILL RECORDING';

    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#080a0d';
      ctx.fillRect(0, 0, 32, 32);

      ctx.strokeStyle = '#ff9f33';
      ctx.lineWidth = 2;
      ctx.strokeRect(5, 5, 22, 22);

      ctx.fillStyle = '#ff9f33';
      ctx.beginPath();
      ctx.arc(16, 16, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Subtle red REC dot in top-right corner
      ctx.fillStyle = '#ff2a2a';
      ctx.beginPath();
      ctx.arc(25, 7, 4, 0, Math.PI * 2);
      ctx.fill();

      const dataUrl = canvas.toDataURL('image/png');
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.type = 'image/png';
      link.href = dataUrl;
    }
  }
}
