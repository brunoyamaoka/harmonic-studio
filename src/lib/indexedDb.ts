import type { Playlist, SetVersion, SetlistItem, Track, WorkspacePrefs } from '../types';

const DB_NAME = 'TraktorHarmonicStudioDB';
const DB_VERSION = 1;
const STORE_NAME = 'studioState';
const PREFS_KEY = 'harmonic_studio_prefs_v3';

export interface PersistedLocalState {
  tracks: Track[];
  playlists: Playlist[];
  setlist: SetlistItem[];
  versions: SetVersion[];
  sourceName: string;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function loadLocalPrefs(): Partial<WorkspacePrefs> | null {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<WorkspacePrefs>;
  } catch {
    return null;
  }
}

export function saveLocalPrefs(prefs: WorkspacePrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors on private browsing
  }
}

export async function loadLocalLibraryState(): Promise<PersistedLocalState | null> {
  try {
    const db = await openDB();
    const result = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get('mainState');
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    if (!result || typeof result !== 'object') return null;
    const data = result as Partial<PersistedLocalState> & {
      playlists?: Array<{ id?: string; name: string; trackIds: string[] }>;
    };
    if (!Array.isArray(data.tracks)) return null;

    return {
      tracks: data.tracks,
      playlists: (data.playlists || []).map((p, idx) => ({
        id: p.id || `pl_${idx}`,
        name: p.name,
        trackIds: Array.isArray(p.trackIds) ? p.trackIds : [],
      })),
      setlist: Array.isArray(data.setlist) ? data.setlist : [],
      versions: Array.isArray(data.versions) ? data.versions : [],
      sourceName: data.sourceName || 'Local IndexedDB',
    };
  } catch {
    return null;
  }
}

export async function saveLocalLibraryState(data: PersistedLocalState): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, 'mainState');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Silently skip if IndexedDB blocked in restricted iframe
  }
}

export async function wipeLocalLibraryState(): Promise<void> {
  try {
    localStorage.removeItem(PREFS_KEY);
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete('mainState');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}
