import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import type {
  CloudLibraryPack,
  NotationMode,
  SetVersion,
  SetlistItem,
  Track,
  TrackSource,
  WorkspacePrefs,
} from '../types';
import { OPEN_KEY_DATA } from './harmonicEngine';
import { OperationType, db, handleFirestoreError } from './firebase';

const VALID_NOTATIONS = new Set<NotationMode>(['openkey', 'camelot', 'musical']);
const VALID_PACK_SOURCES = new Set<Exclude<TrackSource, 'manual'>>([
  'nml',
  'rekordbox',
  'vdj',
  'm3u',
  'csv',
  'ai_scan',
  'curated',
  'demo',
]);

function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm) || bpm < 40) return 124;
  if (bpm > 260) return 260;
  return Math.round(bpm * 100) / 100;
}

function safeKey(k: string): string {
  return OPEN_KEY_DATA[k] ? k : '1m';
}

function safeDocId(prefix: string): string {
  const raw = `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function toIso(ts: unknown): string {
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export interface CompactCloudSetItem {
  uid: string;
  trackId: string;
  customNote: string;
  transpose: number;
  tested: boolean;
  snapshot: {
    title: string;
    artist: string;
    bpm: number;
    openKey: string | null;
    color: number;
    genre: string;
    playtime: number;
    energy: number;
    isStem: boolean;
    comment: string;
  };
}

function serializeSetItems(setlist: SetlistItem[], trackMap: Map<string, Track>): CompactCloudSetItem[] {
  const out: CompactCloudSetItem[] = [];
  for (const item of setlist.slice(0, 120)) {
    const t = trackMap.get(item.trackId);
    if (!t) continue;
    out.push({
      uid: String(item.uid).slice(0, 64),
      trackId: String(item.trackId).slice(0, 80),
      customNote: String(item.customNote || '').slice(0, 240),
      transpose: Math.max(-12, Math.min(12, Math.round(item.transpose || 0))),
      tested: Boolean(item.tested),
      snapshot: {
        title: String(t.title || 'Untitled').slice(0, 180),
        artist: String(t.artist || '—').slice(0, 140),
        bpm: Number((t.bpm || 0).toFixed(2)),
        openKey: t.openKey && OPEN_KEY_DATA[t.openKey] ? t.openKey : null,
        color: t.color >= 1 && t.color <= 7 ? t.color : 0,
        genre: String(t.genre || '').slice(0, 80),
        playtime: Math.max(0, Math.round(t.playtime || 0)),
        energy: Math.max(1, Math.min(5, Math.round(t.energy || 3))),
        isStem: Boolean(t.isStem),
        comment: String(t.comment || '').slice(0, 240),
      },
    });
  }
  return out;
}

export async function loadUserWorkspace(uid: string): Promise<Partial<WorkspacePrefs> | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      djName: typeof d.djName === 'string' ? d.djName : '',
      setTitle: typeof d.setTitle === 'string' ? d.setTitle : 'Harmonic Journey 01',
      notation: VALID_NOTATIONS.has(d.notation) ? d.notation : 'openkey',
      selectedKey: typeof d.selectedKey === 'string' ? safeKey(d.selectedKey) : '1m',
      targetBpm: typeof d.targetBpm === 'number' ? clampBpm(d.targetBpm) : 124,
      keyLock: typeof d.keyLock === 'boolean' ? d.keyLock : true,
      traktorTint: typeof d.traktorTint === 'boolean' ? d.traktorTint : true,
      sound: typeof d.sound === 'boolean' ? d.sound : true,
      showJourney: typeof d.showJourney === 'boolean' ? d.showJourney : true,
      sourceName: typeof d.sourceName === 'string' ? d.sourceName : '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function syncUserWorkspace(uid: string, prefs: WorkspacePrefs): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const mutableFields = {
    djName: String(prefs.djName || '').slice(0, 120),
    setTitle: String(prefs.setTitle || 'Harmonic Journey 01').slice(0, 140),
    notation: VALID_NOTATIONS.has(prefs.notation) ? prefs.notation : 'openkey',
    selectedKey: safeKey(prefs.selectedKey),
    targetBpm: clampBpm(prefs.targetBpm),
    keyLock: Boolean(prefs.keyLock),
    traktorTint: Boolean(prefs.traktorTint),
    sound: Boolean(prefs.sound),
    showJourney: Boolean(prefs.showJourney),
    sourceName: String(prefs.sourceName || '').slice(0, 160),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncActiveSetToCloud(
  uid: string,
  prefs: WorkspacePrefs,
  fluency: number,
  setlist: SetlistItem[],
  trackMap: Map<string, Track>
): Promise<void> {
  await syncUserWorkspace(uid, prefs);
  const path = `users/${uid}/sets/active`;
  const ref = doc(db, 'users', uid, 'sets', 'active');
  const items = serializeSetItems(setlist, trackMap);
  const clampedFluency = Math.max(0, Math.min(100, Math.round(fluency)));
  const name = String(prefs.setTitle || 'Active Set').trim().slice(0, 120) || 'Active Set';

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        name,
        kind: 'active',
        fluency: clampedFluency,
        trackCount: items.length,
        targetBpm: clampBpm(prefs.targetBpm),
        items,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name,
        fluency: clampedFluency,
        trackCount: items.length,
        targetBpm: clampBpm(prefs.targetBpm),
        items,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createCloudVersionSnapshot(
  uid: string,
  prefs: WorkspacePrefs,
  versionName: string,
  fluency: number,
  setlist: SetlistItem[],
  trackMap: Map<string, Track>
): Promise<SetVersion> {
  await syncUserWorkspace(uid, prefs);
  const setId = safeDocId('ver');
  const path = `users/${uid}/sets/${setId}`;
  const items = serializeSetItems(setlist, trackMap);
  const cleanName = versionName.trim().slice(0, 120) || `Snapshot ${new Date().toLocaleTimeString()}`;
  const clampedFluency = Math.max(0, Math.min(100, Math.round(fluency)));

  try {
    await setDoc(doc(db, 'users', uid, 'sets', setId), {
      ownerId: uid,
      name: cleanName,
      kind: 'version',
      fluency: clampedFluency,
      trackCount: items.length,
      targetBpm: clampBpm(prefs.targetBpm),
      items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: setId,
      name: cleanName,
      savedAt: new Date().toISOString(),
      fluency: clampedFluency,
      targetBpm: clampBpm(prefs.targetBpm),
      trackCount: items.length,
      items: items.map(({ uid: itemUid, trackId, customNote, transpose, tested }) => ({
        uid: itemUid,
        trackId,
        customNote,
        transpose,
        tested,
      })),
      source: 'cloud',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export interface CloudSetResult {
  activeSet: {
    items: CompactCloudSetItem[];
    name: string;
    targetBpm: number;
  } | null;
  versions: Array<SetVersion & { cloudItems: CompactCloudSetItem[] }>;
}

export async function fetchCloudSets(uid: string): Promise<CloudSetResult> {
  const path = `users/${uid}/sets`;
  try {
    const q = query(collection(db, 'users', uid, 'sets'), orderBy('updatedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    let activeSet: CloudSetResult['activeSet'] = null;
    const versions: CloudSetResult['versions'] = [];

    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const rawItems = Array.isArray(d.items) ? (d.items as CompactCloudSetItem[]) : [];
      if (docSnap.id === 'active' || d.kind === 'active') {
        activeSet = {
          items: rawItems,
          name: String(d.name || 'Active Set'),
          targetBpm: typeof d.targetBpm === 'number' ? d.targetBpm : 124,
        };
      } else {
        versions.push({
          id: docSnap.id,
          name: String(d.name || 'Untitled Snapshot'),
          savedAt: toIso(d.updatedAt || d.createdAt),
          fluency: typeof d.fluency === 'number' ? d.fluency : 0,
          targetBpm: typeof d.targetBpm === 'number' ? d.targetBpm : 124,
          trackCount: rawItems.length,
          items: rawItems.map((it) => ({
            uid: it.uid,
            trackId: it.trackId,
            customNote: it.customNote || '',
            transpose: it.transpose || 0,
            tested: Boolean(it.tested),
          })),
          cloudItems: rawItems,
          source: 'cloud',
        });
      }
    });

    return { activeSet, versions };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCloudSet(uid: string, setId: string): Promise<void> {
  const path = `users/${uid}/sets/${setId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sets', setId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCloudLibraryPack(
  uid: string,
  prefs: WorkspacePrefs,
  packName: string,
  sourceType: TrackSource,
  tracks: Track[]
): Promise<CloudLibraryPack> {
  await syncUserWorkspace(uid, prefs);
  const libId = safeDocId('lib');
  const path = `users/${uid}/libraries/${libId}`;
  const cleanName = packName.trim().slice(0, 120) || 'Synced Crate';
  const validSource: Exclude<TrackSource, 'manual'> =
    sourceType !== 'manual' && VALID_PACK_SOURCES.has(sourceType) ? sourceType : 'curated';

  const compactTracks = tracks.slice(0, 250).map((t) => ({
    id: String(t.id).slice(0, 80),
    title: String(t.title || 'Untitled').slice(0, 180),
    artist: String(t.artist || '—').slice(0, 140),
    bpm: Number((t.bpm || 0).toFixed(2)),
    openKey: t.openKey && OPEN_KEY_DATA[t.openKey] ? t.openKey : null,
    color: t.color >= 1 && t.color <= 7 ? t.color : 0,
    genre: String(t.genre || '').slice(0, 80),
    label: String(t.label || '').slice(0, 80),
    comment: String(t.comment || '').slice(0, 240),
    playtime: Math.max(0, Math.round(t.playtime || 0)),
    stars: Math.max(0, Math.min(5, Math.round(t.stars || 0))),
    energy: Math.max(1, Math.min(5, Math.round(t.energy || 3))),
    isStem: Boolean(t.isStem),
    fullPath: String(t.fullPath || '').slice(0, 260),
    locKey: String(t.locKey || '').slice(0, 260),
    cues: (t.cues || []).slice(0, 16),
    source: validSource,
  }));

  try {
    await setDoc(doc(db, 'users', uid, 'libraries', libId), {
      ownerId: uid,
      name: cleanName,
      sourceType: validSource,
      trackCount: compactTracks.length,
      tracks: compactTracks,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: libId,
      name: cleanName,
      sourceType: validSource,
      trackCount: compactTracks.length,
      tracks: compactTracks,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchCloudLibraryPacks(uid: string): Promise<CloudLibraryPack[]> {
  const path = `users/${uid}/libraries`;
  try {
    const q = query(collection(db, 'users', uid, 'libraries'), orderBy('updatedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    const packs: CloudLibraryPack[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const tracks = Array.isArray(d.tracks) ? (d.tracks as Track[]) : [];
      packs.push({
        id: docSnap.id,
        name: String(d.name || 'Synced Crate'),
        sourceType: VALID_PACK_SOURCES.has(d.sourceType) ? d.sourceType : 'curated',
        trackCount: tracks.length,
        tracks,
        updatedAt: toIso(d.updatedAt || d.createdAt),
      });
    });
    return packs;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCloudLibraryPack(uid: string, libId: string): Promise<void> {
  const path = `users/${uid}/libraries/${libId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'libraries', libId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
