import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Disc3, Library, ListMusic, Undo2 } from 'lucide-react';
import type {
  CloudLibraryPack,
  CurationOptions,
  EnergyCurveMode,
  LocalAudioAttachment,
  NotationMode,
  Playlist,
  SetVersion,
  SetlistItem,
  SetupProfile,
  Track,
  VibeTag,
  WorkspacePrefs,
} from './types';
import { DEMO_INITIAL_SETLIST, DEMO_PLAYLISTS, DEMO_TRACKS } from './lib/demoLibrary';
import {
  calculateAcousticState,
  computeSetScorecard,
  evaluatePairRelation,
  formatKey,
  OPEN_KEY_DATA,
} from './lib/harmonicEngine';
import {
  buildDJScriptText,
  detectAndParseDJFile,
  exportFullBackupJSON,
  exportSetlistCSV,
  exportSetlistM3U8,
  exportSetlistRekordboxXML,
  exportSetlistTraktorNML,
  extractVibesFromComment,
  makeUid,
  normPath,
  normText,
  type BackupPayload,
} from './lib/djParsers';
import {
  loadLocalLibraryState,
  loadLocalPrefs,
  saveLocalLibraryState,
  saveLocalPrefs,
  wipeLocalLibraryState,
} from './lib/indexedDb';
import { playKeyTriad, playTransitionPair } from './lib/audioSynth';
import {
  decodeAndAnalyzeAudioFile,
  estimatePhraseMixCues,
  getTrackGridAnchorSec,
  hasManualHotCues,
  mergeAutoMixCues,
  suggestAutoVibeTags,
} from './lib/audioAnalyzer';
import { readAudioFileTags } from './lib/audioTagReader';
import { classifyTrackAudioWithGemini } from './lib/audioClassifier';
import { signInWithGoogle, signOutUser, subscribeToAuth } from './lib/firebase';
import {
  createCloudVersionSnapshot,
  deleteCloudLibraryPack,
  deleteCloudSet,
  fetchCloudLibraryPacks,
  fetchCloudSets,
  loadUserWorkspace,
  saveCloudLibraryPack,
  syncActiveSetToCloud,
  type CompactCloudSetItem,
} from './lib/cloudSync';
import { TopBar } from './components/TopBar';
import { StudioIntroBanner } from './components/StudioIntroBanner';
import { HarmonicWheel } from './components/HarmonicWheel';
import {
  LibraryExplorer,
  type BatchLinkProgress,
  type CompatFilter,
  type SortMode,
} from './components/LibraryExplorer';
import { SetlistTimeline } from './components/SetlistTimeline';
import { LocalAudioDeck } from './components/LocalAudioDeck';
import { AiScreenshotModal } from './components/AiScreenshotModal';
import { HarmonizerModal } from './components/HarmonizerModal';
import { CurationModal } from './components/CurationModal';
import { CreatorKitModal } from './components/CreatorKitModal';
import { VersionsCloudModal } from './components/VersionsCloudModal';
import { TrackEditModal } from './components/TrackEditModal';
import { HelpModal } from './components/HelpModal';
import { ImportModal } from './components/ImportModal';
import { RekordboxExportGuideModal } from './components/RekordboxExportGuideModal';

const DEFAULT_PREFS: WorkspacePrefs = {
  djName: '',
  setTitle: 'Jornada Harmônica 01',
  setupProfile: 'traktor',
  notation: 'openkey',
  selectedKey: '1m',
  targetBpm: 124,
  keyLock: true,
  traktorTint: true,
  sound: true,
  showJourney: true,
  sourceName: 'Biblioteca Demo (16 faixas)',
};

const INTRO_STORAGE_KEY = 'harmonic_studio_intro_expanded_v1';
const RB_EXPORT_GUIDE_KEY = 'harmonic_studio_hide_rb_export_guide_v1';

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface LibrarySnapshot {
  tracks: Track[];
  playlists: Playlist[];
  setlist: SetlistItem[];
  sourceName: string;
}

const AUDIO_EXT_RE = /\.(mp3|wav|flac|m4a|ogg|aac|aiff|aif)$/i;

export default function App() {
  const [prefs, setPrefs] = useState<WorkspacePrefs>(() => {
    const saved = loadLocalPrefs();
    return { ...DEFAULT_PREFS, ...(saved || {}) };
  });

  const setupProfile: SetupProfile = prefs.setupProfile || 'traktor';

  const [introExpanded, setIntroExpanded] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(INTRO_STORAGE_KEY);
      return saved === 'true';
    } catch {
      return false;
    }
  });

  const [mobilePanel, setMobilePanel] = useState<'wheel' | 'library' | 'setlist'>('library');

  const [tracks, setTracks] = useState<Track[]>(DEMO_TRACKS);
  const [playlists, setPlaylists] = useState<Playlist[]>(DEMO_PLAYLISTS);
  const [setlist, setSetlist] = useState<SetlistItem[]>(DEMO_INITIAL_SETLIST);
  const [localVersions, setLocalVersions] = useState<SetVersion[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Estado dos filtros da Biblioteca
  const [searchQuery, setSearchQuery] = useState('');
  const [playlistFilter, setPlaylistFilter] = useState('__ALL__');
  const [compatFilter, setCompatFilter] = useState<CompatFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('COMPAT');
  const [selectedTrackIds, setSelectedTrackIds] = useState<Set<string>>(new Set());

  // Deck de Áudio Local
  const [audioMap, setAudioMap] = useState<Record<string, LocalAudioAttachment>>({});
  const [activeDeckTrackId, setActiveDeckTrackId] = useState<string | null>(null);
  const [analyzingTrackIds, setAnalyzingTrackIds] = useState<Set<string>>(new Set());
  const [classifyingTrackIds, setClassifyingTrackIds] = useState<Set<string>>(new Set());
  const [batchLinkProgress, setBatchLinkProgress] = useState<BatchLinkProgress | null>(null);

  // Firebase Auth & Nuvem
  const [user, setUser] = useState<User | null>(null);
  const [cloudVersions, setCloudVersions] = useState<Array<SetVersion & { cloudItems: CompactCloudSetItem[] }>>([]);
  const [cloudPacks, setCloudPacks] = useState<CloudLibraryPack[]>([]);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const cloudHydratedRef = useRef(false);

  // Modais
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [rbExportGuide, setRbExportGuide] = useState<{
    open: boolean;
    exportedCount: number;
    placeholderPathCount: number;
    incompatibleFormats: Array<{ title: string; ext: string }>;
    stemCount: number;
  }>({ open: false, exportedCount: 0, placeholderPathCount: 0, incompatibleFormats: [], stemCount: 0 });
  const [aiScanOpen, setAiScanOpen] = useState(false);
  const [harmonizerOpen, setHarmonizerOpen] = useState(false);
  const [activeEnergyCurve, setActiveEnergyCurve] = useState<EnergyCurveMode | null>(null);
  const [curationOpen, setCurationOpen] = useState(false);
  const [curationInitialSource, setCurationInitialSource] = useState<CurationOptions['source']>('filtered');
  const [creatorKitOpen, setCreatorKitOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // Toast & Desfazer
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const undoStackRef = useRef<SetlistItem[] | null>(null);
  const libraryUndoRef = useRef<LibrarySnapshot | null>(null);

  const toggleIntro = useCallback(() => {
    setIntroExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(INTRO_STORAGE_KEY, String(next));
      } catch {
        // Ignora indisponibilidade de storage
      }
      return next;
    });
  }, []);

  const showToast = useCallback((message: string, opts?: { actionLabel?: string; onAction?: () => void; duration?: number }) => {
    setToast({ message, actionLabel: opts?.actionLabel, onAction: opts?.onAction });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), opts?.duration ?? 4500);
  }, []);

  const pushUndo = useCallback((snapshot: SetlistItem[]) => {
    undoStackRef.current = snapshot.map((x) => ({ ...x }));
  }, []);

  const performUndo = useCallback(() => {
    if (!undoStackRef.current) return;
    setSetlist(undoStackRef.current);
    undoStackRef.current = null;
    showToast('Ordem anterior do setlist restaurada.');
  }, [showToast]);

  const performLibraryUndo = useCallback(() => {
    const snap = libraryUndoRef.current;
    if (!snap) return;
    setTracks(snap.tracks);
    setPlaylists(snap.playlists);
    setSetlist(snap.setlist);
    setPrefs((p) => ({ ...p, sourceName: snap.sourceName }));
    libraryUndoRef.current = null;
    showToast('Biblioteca anterior restaurada.');
  }, [showToast]);

  const handleChangeSetupProfile = useCallback(
    (nextProfile: SetupProfile) => {
      const nextNotation: NotationMode = nextProfile === 'traktor' ? 'openkey' : 'camelot';
      setPrefs((p) => ({ ...p, setupProfile: nextProfile, notation: nextNotation }));
      if (nextProfile === 'cdj') {
        showToast('Perfil CDJ / XDJ (USB): Camelot, Hot Cues A–H e Master Tempo (sem Stems/Key Shift).');
      } else if (nextProfile === 'rekordbox') {
        showToast('Perfil rekordbox / DDJ: Camelot, Hot Cues A–H e exportação .xml em destaque.');
      } else {
        showToast('Perfil Traktor Pro: Open Key, Stems, Key Shift e exportação .nml em destaque.');
      }
    },
    [showToast]
  );

  const handleClearDemoTracks = useCallback(() => {
    const demoIds = new Set(tracks.filter((t) => t.source === 'demo').map((t) => t.id));
    if (demoIds.size === 0) return;

    libraryUndoRef.current = {
      tracks: [...tracks],
      playlists: [...playlists],
      setlist: [...setlist],
      sourceName: prefs.sourceName,
    };

    const remainingTracks = tracks.filter((t) => !demoIds.has(t.id));
    const remainingPlaylists = playlists
      .map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((id) => !demoIds.has(id)) }))
      .filter((pl) => pl.trackIds.length > 0);
    const remainingSetlist = setlist.filter((it) => !demoIds.has(it.trackId));

    setTracks(remainingTracks);
    setPlaylists(remainingPlaylists);
    setSetlist(remainingSetlist);
    setSelectedTrackIds((prev) => {
      const next = new Set(prev);
      demoIds.forEach((id) => next.delete(id));
      return next;
    });
    setPlaylistFilter('__ALL__');
    setPrefs((p) => ({
      ...p,
      sourceName:
        remainingTracks.length === 0 ? 'Biblioteca limpa (pronta para importar)' : p.sourceName,
    }));

    showToast(`${demoIds.size} faixa(s) de exemplo removida(s).`, {
      actionLabel: 'Desfazer',
      onAction: performLibraryUndo,
      duration: 6000,
    });
  }, [tracks, playlists, setlist, prefs.sourceName, performLibraryUndo, showToast]);

  const handleDeleteTracks = useCallback(
    (idsToDelete: string[]) => {
      const delSet = new Set(idsToDelete);
      if (delSet.size === 0) return;

      libraryUndoRef.current = {
        tracks: [...tracks],
        playlists: [...playlists],
        setlist: [...setlist],
        sourceName: prefs.sourceName,
      };

      const remainingTracks = tracks.filter((t) => !delSet.has(t.id));
      const remainingPlaylists = playlists
        .map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((id) => !delSet.has(id)) }))
        .filter((pl) => pl.trackIds.length > 0);
      const remainingSetlist = setlist.filter((it) => !delSet.has(it.trackId));

      setTracks(remainingTracks);
      setPlaylists(remainingPlaylists);
      setSetlist(remainingSetlist);
      setSelectedTrackIds((prev) => {
        const next = new Set(prev);
        delSet.forEach((id) => next.delete(id));
        return next;
      });
      if (remainingTracks.length === 0) {
        setPlaylistFilter('__ALL__');
        setPrefs((p) => ({ ...p, sourceName: 'Biblioteca limpa (pronta para importar)' }));
      }

      showToast(
        `${delSet.size} faixa${delSet.size === 1 ? '' : 's'} removida${delSet.size === 1 ? '' : 's'} da biblioteca.`,
        {
          actionLabel: 'Desfazer',
          onAction: performLibraryUndo,
          duration: 6000,
        }
      );
    },
    [tracks, playlists, setlist, prefs.sourceName, performLibraryUndo, showToast]
  );

  const handleRestoreDemo = useCallback(() => {
    setTracks(DEMO_TRACKS);
    setPlaylists(DEMO_PLAYLISTS);
    setSetlist(DEMO_INITIAL_SETLIST);
    setSelectedTrackIds(new Set());
    setPlaylistFilter('__ALL__');
    setPrefs((p) => ({ ...p, sourceName: 'Biblioteca Demo (16 faixas)' }));
    showToast('16 faixas de exemplo recarregadas.');
  }, [showToast]);

  const trackMap = useMemo(() => {
    const map = new Map<string, Track>();
    tracks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tracks]);

  const scorecard = useMemo(
    () => computeSetScorecard(setlist, trackMap, prefs.targetBpm, prefs.keyLock),
    [setlist, trackMap, prefs.targetBpm, prefs.keyLock]
  );

  // Carregamento inicial do IndexedDB
  useEffect(() => {
    let active = true;
    void loadLocalLibraryState().then((loaded) => {
      if (!active) return;
      if (loaded) {
        setTracks(loaded.tracks);
        setPlaylists(loaded.playlists);
        const ids = new Set(loaded.tracks.map((t) => t.id));
        setSetlist(loaded.setlist.filter((it) => ids.has(it.trackId)));
        setLocalVersions(loaded.versions.map((v) => ({ ...v, source: 'local' })));
        if (loaded.sourceName) {
          setPrefs((p) => ({ ...p, sourceName: loaded.sourceName }));
        }
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    saveLocalPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      void saveLocalLibraryState({
        tracks,
        playlists,
        setlist,
        versions: localVersions,
        sourceName: prefs.sourceName,
      });
    }, 500);
    return () => window.clearTimeout(t);
  }, [hydrated, tracks, playlists, setlist, localVersions, prefs.sourceName]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setImportModalOpen(false);
        setRbExportGuide((g) => ({ ...g, open: false }));
        setAiScanOpen(false);
        setHarmonizerOpen(false);
        setCurationOpen(false);
        setCreatorKitOpen(false);
        setVersionsOpen(false);
        setEditingTrack(null);
        setHelpOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    return () => {
      Object.values(audioMap).forEach((a) => URL.revokeObjectURL(a.objectUrl));
    };
  }, []);

  const hydrateCloudItemsIntoLibrary = useCallback(
    (cloudItems: CompactCloudSetItem[]): SetlistItem[] => {
      const missingTracks: Track[] = [];
      cloudItems.forEach((ci) => {
        if (!trackMap.has(ci.trackId) && ci.snapshot) {
          missingTracks.push({
            id: ci.trackId,
            title: ci.snapshot.title,
            artist: ci.snapshot.artist,
            bpm: ci.snapshot.bpm,
            openKey: ci.snapshot.openKey,
            color: ci.snapshot.color || 0,
            genre: ci.snapshot.genre || '',
            label: '',
            comment: ci.snapshot.comment || '',
            playtime: ci.snapshot.playtime || 0,
            stars: 0,
            energy: ci.snapshot.energy || 3,
            isStem: Boolean(ci.snapshot.isStem),
            fullPath: '',
            locKey: '',
            cues: [],
            source: 'curated',
          });
        }
      });
      if (missingTracks.length > 0) {
        setTracks((prev) => [...prev, ...missingTracks]);
      }
      return cloudItems.map((ci) => ({
        uid: ci.uid || makeUid('set'),
        trackId: ci.trackId,
        customNote: ci.customNote || '',
        transpose: ci.transpose || 0,
        tested: Boolean(ci.tested),
      }));
    },
    [trackMap]
  );

  useEffect(() => {
    const unsub = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        cloudHydratedRef.current = false;
        setCloudVersions([]);
        setCloudPacks([]);
        setCloudSyncStatus('idle');
        return;
      }

      setCloudSyncStatus('syncing');
      void (async () => {
        try {
          const [remotePrefs, remoteSets, remotePacks] = await Promise.all([
            loadUserWorkspace(nextUser.uid),
            fetchCloudSets(nextUser.uid),
            fetchCloudLibraryPacks(nextUser.uid),
          ]);
          if (remotePrefs) {
            setPrefs((prev) => ({ ...prev, ...remotePrefs }));
          }
          setCloudVersions(remoteSets.versions);
          setCloudPacks(remotePacks);
          if (remoteSets.activeSet && remoteSets.activeSet.items.length > 0) {
            const restored = hydrateCloudItemsIntoLibrary(remoteSets.activeSet.items);
            setSetlist(restored);
          }
          cloudHydratedRef.current = true;
          setCloudSyncStatus('synced');
        } catch (err) {
          console.error('Erro ao carregar dados da nuvem:', err);
          setCloudSyncStatus('error');
        }
      })();
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!user || !hydrated || !cloudHydratedRef.current) return;
    if (!user.emailVerified) return;

    setCloudSyncStatus('syncing');
    const timer = window.setTimeout(() => {
      void syncActiveSetToCloud(user.uid, prefs, scorecard.fluency, setlist, trackMap)
        .then(() => setCloudSyncStatus('synced'))
        .catch(() => setCloudSyncStatus('error'));
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [user, hydrated, prefs, setlist, scorecard.fluency, trackMap]);

  const mergeImportedTracks = useCallback(
    (
      incoming: Track[],
      newPlaylists: Playlist[],
      sourceLabel: string,
      replaceExisting?: boolean,
      detectedSourceType?: Track['source']
    ) => {
      const onlyDemo =
        tracks.length > 0 && tracks.every((t) => t.source === 'demo');
      const shouldReplace = replaceExisting ?? onlyDemo;
      const base = shouldReplace ? [] : tracks.filter((t) => !(onlyDemo && t.source === 'demo'));

      const keyOf = (t: Track) =>
        t.locKey || normPath(t.fullPath) || `${normText(t.title)}|${normText(t.artist)}`;

      const existingByKey = new Map<string, Track>();
      base.forEach((t) => existingByKey.set(keyOf(t), t));

      const idRemap = new Map<string, string>();
      let addedCount = 0;

      incoming.forEach((t) => {
        const k = keyOf(t);
        const found = existingByKey.get(k);
        const initialCues =
          hasManualHotCues(t.cues)
            ? t.cues
            : t.playtime >= 45
              ? mergeAutoMixCues(t.cues, estimatePhraseMixCues(t.playtime, t.bpm))
              : t.cues;
        if (found) {
          idRemap.set(t.id, found.id);
          if (!found.openKey && t.openKey) found.openKey = t.openKey;
          if (!found.bpm && t.bpm) found.bpm = t.bpm;
          if (!found.color && t.color) found.color = t.color;
          if (!found.comment && t.comment) found.comment = t.comment;
          if (!hasManualHotCues(found.cues) && initialCues.length > 0) found.cues = initialCues;
        } else {
          const trackToAdd = initialCues !== t.cues ? { ...t, cues: initialCues } : t;
          existingByKey.set(k, trackToAdd);
          base.push(trackToAdd);
          idRemap.set(t.id, t.id);
          addedCount++;
        }
      });

      const remappedPlaylists = newPlaylists
        .map((pl) => ({
          ...pl,
          trackIds: Array.from(new Set(pl.trackIds.map((id) => idRemap.get(id) || id))),
        }))
        .filter((pl) => pl.trackIds.length > 0);

      setTracks(base);
      setPlaylists((prev) => (shouldReplace ? remappedPlaylists : [...prev, ...remappedPlaylists]));
      if (shouldReplace) {
        setSetlist([]);
        setSelectedTrackIds(new Set());
      }
      if (remappedPlaylists.length > 0) {
        setPlaylistFilter(remappedPlaylists[remappedPlaylists.length - 1].id);
      } else {
        setPlaylistFilter('__ALL__');
      }

      let nextBpm = prefs.targetBpm;
      if (shouldReplace) {
        const bpms = base
          .map((t) => t.bpm)
          .filter((b) => b >= 60 && b <= 220)
          .sort((a, b) => a - b);
        if (bpms.length > 0) nextBpm = Math.round(bpms[Math.floor(bpms.length / 2)]);
      }

      setPrefs((p) => ({
        ...p,
        sourceName: sourceLabel,
        targetBpm: nextBpm,
        ...(detectedSourceType === 'rekordbox' && onlyDemo
          ? { setupProfile: p.setupProfile === 'cdj' ? 'cdj' : 'rekordbox', notation: 'camelot' as NotationMode }
          : {}),
      }));

      const firstIds =
        remappedPlaylists[0]?.trackIds || incoming.map((t) => idRemap.get(t.id) || t.id);

      showToast(
        `${incoming.length} faixas importadas (${addedCount} novas)${remappedPlaylists.length ? ` · ${remappedPlaylists.length} pasta(s)` : ''}.`,
        {
          actionLabel: 'Carregar no Set',
          onAction: () => {
            pushUndo(setlist);
            setSetlist(
              firstIds.slice(0, 120).map((id) => ({
                uid: makeUid('set'),
                trackId: id,
                customNote: '',
                transpose: 0,
                tested: false,
              }))
            );
            showToast('Pasta carregada no setlist.', {
              actionLabel: 'Desfazer',
              onAction: performUndo,
            });
          },
          duration: 7000,
        }
      );
    },
    [prefs.targetBpm, tracks, setlist, pushUndo, performUndo, showToast]
  );

  const libraryReferenceBpm = useMemo(() => {
    const bpms = tracks
      .map((t) => t.bpm)
      .filter((b) => b >= 60 && b <= 220)
      .sort((a, b) => a - b);
    if (bpms.length > 0) return bpms[Math.floor(bpms.length / 2)];
    return prefs.targetBpm || 128;
  }, [tracks, prefs.targetBpm]);

  const attachAudioToTrack = useCallback(
    async (trackId: string, file: File, opts?: { bpmHint?: number; silent?: boolean; refBpm?: number }) => {
      setAnalyzingTrackIds((prev) => new Set(prev).add(trackId));
      try {
        const existingTrack = trackMap.get(trackId);
        const tags = await readAudioFileTags(file);

        const knownBpm = existingTrack?.bpm || tags.bpm || opts?.bpmHint || 0;
        const knownKey = existingTrack?.openKey || tags.openKey || null;

        const objectUrl = URL.createObjectURL(file);
        const { durationSec, peaks, analysis, summary } = await decodeAndAnalyzeAudioFile(file, knownBpm, {
          barCount: 130,
          needsBpm: knownBpm <= 0,
          needsKey: !knownKey,
        });

        const finalBpm = knownBpm > 0 ? knownBpm : analysis.detectedBpm || 0;
        const finalKey = knownKey || analysis.detectedOpenKey || null;
        const tagVibes = tags.comment ? extractVibesFromComment(tags.comment) : [];

        const refBpm = opts?.refBpm || libraryReferenceBpm;
        const suggestedVibes =
          tagVibes.length > 0
            ? tagVibes
            : suggestAutoVibeTags(
                {
                  title: existingTrack?.title || tags.title || file.name,
                  artist: existingTrack?.artist || tags.artist || '',
                  genre: existingTrack?.genre || tags.genre || '',
                  label: existingTrack?.label || tags.label || '',
                  comment: existingTrack?.comment || tags.comment || '',
                  bpm: finalBpm,
                  energy: analysis.energy,
                },
                { referenceBpm: refBpm, analysis: summary }
              );

        setAudioMap((prev) => {
          if (prev[trackId]) URL.revokeObjectURL(prev[trackId].objectUrl);
          return {
            ...prev,
            [trackId]: {
              trackId,
              fileName: file.name,
              file,
              objectUrl,
              durationSec,
              peaks,
              analysis: summary,
            },
          };
        });

        let cuesAddedCount = 0;
        setTracks((prev) =>
          prev.map((t) => {
            if (t.id !== trackId) return t;
            const shouldAddCues = !hasManualHotCues(t.cues) && analysis.suggestedCues.length > 0;
            if (shouldAddCues) cuesAddedCount = analysis.suggestedCues.length;
            const shouldAddVibes = (!t.vibes || t.vibes.length === 0) && suggestedVibes.length > 0;
            return {
              ...t,
              title: t.title || tags.title || t.title,
              artist: t.artist && t.artist !== '—' && t.artist !== 'Áudio Local' ? t.artist : tags.artist || t.artist,
              bpm: t.bpm > 0 ? t.bpm : finalBpm,
              openKey: t.openKey || finalKey,
              genre: t.genre || tags.genre || '',
              label: t.label || tags.label || '',
              comment: t.comment || tags.comment || '',
              playtime: !t.playtime && durationSec > 0 ? Math.round(durationSec) : t.playtime,
              energy: analysis.energy,
              vibes: shouldAddVibes ? suggestedVibes : t.vibes,
              cues: shouldAddCues ? mergeAutoMixCues(t.cues, analysis.suggestedCues) : t.cues,
            };
          })
        );

        setActiveDeckTrackId(trackId);
        if (!opts?.silent) {
          const extras: string[] = [];
          if (finalBpm > 0 && !existingTrack?.bpm) extras.push(`${finalBpm} BPM`);
          if (finalKey && !existingTrack?.openKey) extras.push(formatKey(finalKey, prefs.notation));
          if (cuesAddedCount > 0) extras.push(`${cuesAddedCount} Hot Cues`);
          if (suggestedVibes.length > 0 && (!existingTrack?.vibes || existingTrack.vibes.length === 0)) {
            extras.push(suggestedVibes.join(', '));
          }
          const cacheMsg = summary.fromCache ? ' (cache)' : '';
          showToast(
            `"${file.name}" analisado: E${analysis.energy}${extras.length ? ` · ${extras.join(' · ')}` : ''}${cacheMsg}.`
          );
        }
        return { durationSec, analysis, summary, tags, finalBpm, finalKey, suggestedVibes };
      } catch {
        if (!opts?.silent) {
          showToast(`Não foi possível decodificar o áudio "${file.name}".`);
        }
        return null;
      } finally {
        setAnalyzingTrackIds((prev) => {
          const next = new Set(prev);
          next.delete(trackId);
          return next;
        });
      }
    },
    [trackMap, libraryReferenceBpm, prefs.notation, showToast]
  );

  const handleAnalyzeTrackAudio = useCallback(
    async (trackId: string) => {
      const attachment = audioMap[trackId];
      if (!attachment?.file) {
        showToast('Anexe um arquivo de áudio local nesta faixa primeiro.');
        return;
      }
      const existingTrack = trackMap.get(trackId);
      setAnalyzingTrackIds((prev) => new Set(prev).add(trackId));
      try {
        const tags = await readAudioFileTags(attachment.file);
        const knownBpm = existingTrack?.bpm || tags.bpm || 0;
        const knownKey = existingTrack?.openKey || tags.openKey || null;

        const gridAnchorSec = getTrackGridAnchorSec(existingTrack?.cues);
        const { durationSec, peaks, analysis, summary } = await decodeAndAnalyzeAudioFile(
          attachment.file,
          knownBpm,
          {
            barCount: 130,
            forceReanalyze: true,
            needsBpm: knownBpm <= 0,
            needsKey: !knownKey,
            gridAnchorSec,
          }
        );

        const finalBpm = knownBpm > 0 ? knownBpm : analysis.detectedBpm || 0;
        const finalKey = knownKey || analysis.detectedOpenKey || null;
        const suggestedVibes = suggestAutoVibeTags(
          {
            title: existingTrack?.title || tags.title || attachment.fileName,
            artist: existingTrack?.artist || tags.artist || '',
            genre: existingTrack?.genre || tags.genre || '',
            label: existingTrack?.label || tags.label || '',
            comment: existingTrack?.comment || tags.comment || '',
            bpm: finalBpm,
            energy: analysis.energy,
          },
          { referenceBpm: libraryReferenceBpm, analysis: summary }
        );

        setAudioMap((prev) => {
          const cur = prev[trackId];
          if (!cur) return prev;
          return {
            ...prev,
            [trackId]: {
              ...cur,
              durationSec: durationSec || cur.durationSec,
              peaks: peaks.length > 0 ? peaks : cur.peaks,
              analysis: summary,
            },
          };
        });
        let cuesApplied = 0;
        setTracks((prev) =>
          prev.map((t) => {
            if (t.id !== trackId) return t;
            const shouldAddCues = !hasManualHotCues(t.cues) && analysis.suggestedCues.length > 0;
            if (shouldAddCues) cuesApplied = analysis.suggestedCues.length;
            const shouldAddVibes = (!t.vibes || t.vibes.length === 0) && suggestedVibes.length > 0;
            return {
              ...t,
              bpm: t.bpm > 0 ? t.bpm : finalBpm,
              openKey: t.openKey || finalKey,
              genre: t.genre || tags.genre || '',
              label: t.label || tags.label || '',
              comment: t.comment || tags.comment || '',
              playtime: !t.playtime && durationSec > 0 ? Math.round(durationSec) : t.playtime,
              energy: analysis.energy,
              vibes: shouldAddVibes ? suggestedVibes : t.vibes,
              cues: shouldAddCues ? mergeAutoMixCues(t.cues, analysis.suggestedCues) : t.cues,
            };
          })
        );
        const parts: string[] = [`E${analysis.energy}`, `RMS ${analysis.rmsDb} dB`];
        if (finalBpm > 0) parts.push(`${finalBpm} BPM`);
        if (finalKey) parts.push(formatKey(finalKey, prefs.notation));
        if (cuesApplied > 0) parts.push(`+${cuesApplied} Hot Cues`);
        showToast(`Áudio analisado: ${parts.join(' · ')}.`);
      } catch {
        showToast(`Não foi possível analisar o áudio "${attachment.fileName}".`);
      } finally {
        setAnalyzingTrackIds((prev) => {
          const next = new Set(prev);
          next.delete(trackId);
          return next;
        });
      }
    },
    [audioMap, trackMap, libraryReferenceBpm, prefs.notation, showToast]
  );

  const handleClassifyTrackAudio = useCallback(
    async (trackId: string) => {
      const attachment = audioMap[trackId];
      if (!attachment?.file) {
        showToast('Anexe um arquivo de áudio local nesta faixa primeiro.');
        return;
      }
      const existingTrack = trackMap.get(trackId);
      setClassifyingTrackIds((prev) => new Set(prev).add(trackId));
      try {
        const dropCue = existingTrack?.cues.find((c) => /\bdrop\b/i.test(c.name));
        const dropSec = dropCue ? dropCue.startMs / 1000 : undefined;

        const result = await classifyTrackAudioWithGemini(attachment.file, {
          dropSec,
          title: existingTrack?.title,
          artist: existingTrack?.artist,
          bpm: existingTrack?.bpm,
          genre: existingTrack?.genre,
        });

        setTracks((prev) =>
          prev.map((t) => {
            if (t.id !== trackId) return t;
            const shouldUpdateGenre =
              result.subgenre.code !== 'non_psy_electronic' &&
              result.subgenre.confidence >= 0.45 &&
              (!t.genre || /^(psytrance|psy|trance|electronic|other|unknown)$/i.test(t.genre.trim()));
            return {
              ...t,
              genre: shouldUpdateGenre ? result.subgenre.label : t.genre,
              vibes: result.vibes.length > 0 ? result.vibes : t.vibes,
              energy: result.suggestedEnergy ?? t.energy,
            };
          })
        );

        const confPct = Math.round(result.subgenre.confidence * 100);
        const vocalNote = result.hasVocal.value
          ? ` · Vocal (${Math.round(result.hasVocal.probability * 100)}%)`
          : '';
        const cacheNote = result.fromCache ? ' (cache)' : '';
        showToast(
          `IA (${result.model}): ${result.subgenre.label} (${confPct}%) · ${result.vibe.primary}${vocalNote}${cacheNote}.`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Falha ao classificar o áudio com IA.';
        showToast(msg);
      } finally {
        setClassifyingTrackIds((prev) => {
          const next = new Set(prev);
          next.delete(trackId);
          return next;
        });
      }
    },
    [audioMap, trackMap, showToast]
  );

  const handleUpdateTracksEnergy = useCallback(
    (trackIds: string[], energy: number) => {
      const clamped = Math.min(5, Math.max(1, Math.round(energy)));
      const idSet = new Set(trackIds);
      if (idSet.size === 0) return;
      setTracks((prev) => prev.map((t) => (idSet.has(t.id) ? { ...t, energy: clamped } : t)));
      if (idSet.size > 1) {
        showToast(`Energia E${clamped} aplicada em ${idSet.size} faixas.`);
      }
    },
    [showToast]
  );

  const handleToggleTracksVibe = useCallback(
    (trackIds: string[], vibe: VibeTag) => {
      const idSet = new Set(trackIds);
      if (idSet.size === 0) return;
      let removedInBatch = false;
      setTracks((prev) => {
        const targets = prev.filter((t) => idSet.has(t.id));
        const allHaveVibe = targets.length > 0 && targets.every((t) => (t.vibes || []).includes(vibe));
        removedInBatch = allHaveVibe;
        return prev.map((t) => {
          if (!idSet.has(t.id)) return t;
          const current = t.vibes || [];
          const nextVibes = allHaveVibe
            ? current.filter((v) => v !== vibe)
            : current.includes(vibe)
              ? current
              : [...current, vibe];
          return { ...t, vibes: nextVibes.length > 0 ? nextVibes : undefined };
        });
      });
      if (idSet.size > 1) {
        showToast(
          removedInBatch
            ? `Tag "${vibe}" removida de ${idSet.size} faixas.`
            : `Tag "${vibe}" aplicada em ${idSet.size} faixas.`
        );
      }
    },
    [showToast]
  );

  const handleAutoTagVibes = useCallback(
    (trackIds: string[]) => {
      const idSet = new Set(trackIds);
      if (idSet.size === 0) return;
      setTracks((prev) => {
        const bpms = prev
          .filter((t) => idSet.has(t.id) && t.bpm >= 60 && t.bpm <= 220)
          .map((t) => t.bpm)
          .sort((a, b) => a - b);
        const refBpm = bpms.length > 0 ? bpms[Math.floor(bpms.length / 2)] : libraryReferenceBpm;
        return prev.map((t) => {
          if (!idSet.has(t.id)) return t;
          const autoVibes = suggestAutoVibeTags(t, {
            referenceBpm: refBpm,
            analysis: audioMap[t.id]?.analysis,
          });
          return { ...t, vibes: autoVibes.length > 0 ? autoVibes : t.vibes };
        });
      });
      showToast(`Auto-Vibe aplicada em ${idSet.size} faixa${idSet.size === 1 ? '' : 's'} (calibração automática).`);
    },
    [audioMap, libraryReferenceBpm, showToast]
  );

  const handleAutoCuesMix = useCallback(
    async (trackIds: string[]) => {
      const idSet = new Set(trackIds);
      if (idSet.size === 0) return;

      const withAudio: string[] = [];
      let phraseUpdated = 0;
      let skippedManual = 0;

      setTracks((prev) =>
        prev.map((t) => {
          if (!idSet.has(t.id)) return t;
          if (hasManualHotCues(t.cues)) {
            skippedManual++;
            return t;
          }
          if (audioMap[t.id]?.file) {
            withAudio.push(t.id);
            return t;
          }
          const est = estimatePhraseMixCues(t.playtime || 240, t.bpm);
          if (est.length > 0) {
            phraseUpdated++;
            return { ...t, cues: mergeAutoMixCues(t.cues, est) };
          }
          return t;
        })
      );

      let realAnalyzed = 0;
      for (const tid of withAudio) {
        const attachment = audioMap[tid];
        if (!attachment?.file) continue;
        const res = await attachAudioToTrack(tid, attachment.file, { silent: true });
        if (res) realAnalyzed++;
      }

      const parts: string[] = [];
      if (realAnalyzed > 0) parts.push(`${realAnalyzed} via Web Audio (1º Kick/Drop/Mix-Out/Fim)`);
      if (phraseUpdated > 0) parts.push(`${phraseUpdated} por fraseado BPM`);
      if (skippedManual > 0) parts.push(`${skippedManual} com Hot Cues manuais preservados`);
      showToast(
        parts.length > 0
          ? `Auto-Cues Mix: ${parts.join(' · ')}.`
          : 'Nenhuma faixa sem Hot Cues manuais encontrada na seleção.'
      );
    },
    [audioMap, attachAudioToTrack, showToast]
  );

  const getFolderLinkTargetTracks = useCallback((): { targets: Track[]; scopeLabel: string } => {
    if (selectedTrackIds.size > 0) {
      const selected = tracks.filter((t) => selectedTrackIds.has(t.id));
      return { targets: selected, scopeLabel: `${selected.length} selecionada(s)` };
    }
    const activePl = playlistFilter !== '__ALL__' ? playlists.find((p) => p.id === playlistFilter) : null;
    if (activePl) {
      const plTracks = tracks.filter((t) => activePl.trackIds.includes(t.id));
      return { targets: plTracks, scopeLabel: `playlist "${activePl.name}"` };
    }
    return { targets: tracks, scopeLabel: 'biblioteca' };
  }, [selectedTrackIds, playlistFilter, playlists, tracks]);

  const runBatchLinkMatches = useCallback(
    async (matches: Array<{ track: Track; file: File }>, targetCount: number, scopeLabel: string) => {
      let analyzedCount = 0;
      let lastTrackId: string | null = null;
      try {
        for (let i = 0; i < matches.length; i++) {
          const { track, file } = matches[i];
          setBatchLinkProgress({ current: i + 1, total: matches.length, fileName: file.name });
          await new Promise((r) => window.setTimeout(r, 10));
          const res = await attachAudioToTrack(track.id, file, {
            silent: true,
            refBpm: libraryReferenceBpm,
          });
          if (res) {
            analyzedCount++;
            lastTrackId = track.id;
          }
        }
      } finally {
        setBatchLinkProgress(null);
      }

      if (lastTrackId) setActiveDeckTrackId(lastTrackId);
      showToast(
        `Pasta vinculada (${scopeLabel}): ${analyzedCount}/${targetCount} faixa(s) pareadas e analisadas (Energia, Mix-In/Mix-Out Hot Cues e Auto-Vibe).`
      );
    },
    [attachAudioToTrack, libraryReferenceBpm, showToast]
  );

  const handleLinkAudioFolder = useCallback(
    async (fileList: FileList | File[]) => {
      const allFiles = Array.from(fileList);
      const audioFiles = allFiles.filter((f) => f.type.startsWith('audio/') || AUDIO_EXT_RE.test(f.name));
      if (audioFiles.length === 0) {
        showToast('Nenhum arquivo de áudio (.mp3, .wav, .flac, .m4a, .aiff, .ogg) encontrado nesta pasta.');
        return;
      }

      const byParentAndFile = new Map<string, File>();
      const byFileName = new Map<string, File>();
      const byBaseName = new Map<string, File>();

      for (const f of audioFiles) {
        const relPath = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).replace(/\\/g, '/');
        const segments = relPath.split('/').filter(Boolean);
        const fileNameNorm = normText(f.name);
        const baseNameNorm = normText(f.name.replace(AUDIO_EXT_RE, ''));
        if (segments.length >= 2) {
          const parentFileKey = `${normText(segments[segments.length - 2])}/${baseNameNorm}`;
          if (!byParentAndFile.has(parentFileKey)) byParentAndFile.set(parentFileKey, f);
        }
        if (fileNameNorm && !byFileName.has(fileNameNorm)) byFileName.set(fileNameNorm, f);
        if (baseNameNorm && !byBaseName.has(baseNameNorm)) byBaseName.set(baseNameNorm, f);
      }

      const { targets: targetTracks, scopeLabel } = getFolderLinkTargetTracks();

      const matches: Array<{ track: Track; file: File }> = [];
      for (const t of targetTracks) {
        const normFull = String(t.fullPath || '').replace(/\\/g, '/');
        const pathSegs = normFull.split('/').filter(Boolean);
        const pathFile = pathSegs.length > 0 ? pathSegs[pathSegs.length - 1] : '';
        const pathFileNorm = normText(pathFile);
        const pathBaseNorm = normText(pathFile.replace(AUDIO_EXT_RE, ''));
        const parentKey =
          pathSegs.length >= 2 && pathBaseNorm
            ? `${normText(pathSegs[pathSegs.length - 2])}/${pathBaseNorm}`
            : '';

        let matchedFile: File | undefined =
          (parentKey ? byParentAndFile.get(parentKey) : undefined) ||
          (pathFileNorm ? byFileName.get(pathFileNorm) : undefined) ||
          (pathBaseNorm ? byBaseName.get(pathBaseNorm) : undefined);

        if (!matchedFile) {
          const titleNorm = normText(t.title);
          const artistTitleNorm = normText(`${t.artist} ${t.title}`);
          matchedFile =
            (artistTitleNorm ? byBaseName.get(artistTitleNorm) : undefined) ||
            (titleNorm ? byBaseName.get(titleNorm) : undefined);
          if (!matchedFile && titleNorm.length >= 5) {
            for (const [bKey, f] of byBaseName.entries()) {
              if (bKey.includes(titleNorm)) {
                matchedFile = f;
                break;
              }
            }
          }
        }

        if (matchedFile) {
          matches.push({ track: t, file: matchedFile });
        }
      }

      if (matches.length === 0) {
        showToast(
          `Nenhuma das ${targetTracks.length} faixas (${scopeLabel}) correspondeu aos áudios desta pasta.`
        );
        return;
      }

      await runBatchLinkMatches(matches, targetTracks.length, scopeLabel);
    },
    [getFolderLinkTargetTracks, runBatchLinkMatches, showToast]
  );

  /**
   * Uses File System Access API (showDirectoryPicker) on Chrome/Edge so the browser does NOT show
   * the misleading "Upload 1800 files?" dialog, and reads ONLY the files matching the target tracks.
   * Returns true if handled via showDirectoryPicker, or false to fall back to <input webkitdirectory>.
   */
  const handlePickAudioFolderNative = useCallback(async (): Promise<boolean> => {
    type FsFileHandle = { kind: 'file'; name: string; getFile: () => Promise<File> };
    type FsDirHandle = {
      kind: 'directory';
      name: string;
      values: () => AsyncIterable<FsFileHandle | FsDirHandle>;
    };
    const picker = (window as unknown as { showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<FsDirHandle> })
      .showDirectoryPicker;
    if (typeof picker !== 'function') return false;

    try {
      const rootDir = await picker({ mode: 'read' });
      const { targets: targetTracks, scopeLabel } = getFolderLinkTargetTracks();
      if (targetTracks.length === 0) return true;

      setBatchLinkProgress({ current: 0, total: targetTracks.length, fileName: `Buscando ${targetTracks.length} faixa(s) na pasta...` });

      const byParentAndFile = new Map<string, FsFileHandle>();
      const byFileName = new Map<string, FsFileHandle>();
      const byBaseName = new Map<string, FsFileHandle>();

      const walkDir = async (dir: FsDirHandle, parentName: string, depth = 0) => {
        if (depth > 8) return;
        for await (const entry of dir.values()) {
          if (entry.kind === 'directory') {
            await walkDir(entry, entry.name, depth + 1);
          } else if (AUDIO_EXT_RE.test(entry.name)) {
            const fileNameNorm = normText(entry.name);
            const baseNameNorm = normText(entry.name.replace(AUDIO_EXT_RE, ''));
            if (parentName && baseNameNorm) {
              const pKey = `${normText(parentName)}/${baseNameNorm}`;
              if (!byParentAndFile.has(pKey)) byParentAndFile.set(pKey, entry);
            }
            if (fileNameNorm && !byFileName.has(fileNameNorm)) byFileName.set(fileNameNorm, entry);
            if (baseNameNorm && !byBaseName.has(baseNameNorm)) byBaseName.set(baseNameNorm, entry);
          }
        }
      };

      await walkDir(rootDir, rootDir.name);

      const matches: Array<{ track: Track; file: File }> = [];
      for (const t of targetTracks) {
        const normFull = String(t.fullPath || '').replace(/\\/g, '/');
        const pathSegs = normFull.split('/').filter(Boolean);
        const pathFile = pathSegs.length > 0 ? pathSegs[pathSegs.length - 1] : '';
        const pathFileNorm = normText(pathFile);
        const pathBaseNorm = normText(pathFile.replace(AUDIO_EXT_RE, ''));
        const parentKey =
          pathSegs.length >= 2 && pathBaseNorm
            ? `${normText(pathSegs[pathSegs.length - 2])}/${pathBaseNorm}`
            : '';

        let handle: FsFileHandle | undefined =
          (parentKey ? byParentAndFile.get(parentKey) : undefined) ||
          (pathFileNorm ? byFileName.get(pathFileNorm) : undefined) ||
          (pathBaseNorm ? byBaseName.get(pathBaseNorm) : undefined);

        if (!handle) {
          const titleNorm = normText(t.title);
          const artistTitleNorm = normText(`${t.artist} ${t.title}`);
          handle =
            (artistTitleNorm ? byBaseName.get(artistTitleNorm) : undefined) ||
            (titleNorm ? byBaseName.get(titleNorm) : undefined);
          if (!handle && titleNorm.length >= 5) {
            for (const [bKey, h] of byBaseName.entries()) {
              if (bKey.includes(titleNorm)) {
                handle = h;
                break;
              }
            }
          }
        }

        if (handle) {
          const file = await handle.getFile();
          matches.push({ track: t, file });
        }
      }

      if (matches.length === 0) {
        setBatchLinkProgress(null);
        showToast(`Nenhuma das ${targetTracks.length} faixas (${scopeLabel}) foi encontrada na pasta "${rootDir.name}".`);
        return true;
      }

      await runBatchLinkMatches(matches, targetTracks.length, scopeLabel);
      return true;
    } catch (err) {
      setBatchLinkProgress(null);
      if (err instanceof DOMException && err.name === 'AbortError') {
        return true; // User cancelled folder picker
      }
      return false; // Fallback to webkitdirectory input
    }
  }, [getFolderLinkTargetTracks, runBatchLinkMatches, showToast]);

  const handleImportFiles = useCallback(
    async (fileList: FileList | File[], replaceLibrary?: boolean) => {
      const files = Array.from(fileList);
      const audioFiles = files.filter((f) => f.type.startsWith('audio/') || AUDIO_EXT_RE.test(f.name));
      const dataFiles = files.filter((f) => !audioFiles.includes(f));

      for (const f of dataFiles) {
        try {
          const text = await f.text();
          if (f.name.toLowerCase().endsWith('.json')) {
            const parsed = JSON.parse(text) as BackupPayload;
            if (!parsed || !Array.isArray(parsed.tracks)) throw new Error('Backup JSON inválido.');
            setTracks(parsed.tracks);
            setPlaylists(parsed.playlists || []);
            setSetlist(parsed.setlist || []);
            setLocalVersions((parsed.versions || []).map((v) => ({ ...v, source: 'local' })));
            setPrefs((p) => ({
              ...p,
              djName: parsed.djName ?? p.djName,
              setTitle: parsed.setTitle || p.setTitle,
              selectedKey:
                parsed.selectedKey && OPEN_KEY_DATA[parsed.selectedKey] ? parsed.selectedKey : p.selectedKey,
              targetBpm: parsed.targetBpm || p.targetBpm,
              notation: parsed.notation || p.notation,
              sourceName: `Backup: ${f.name}`,
            }));
            showToast(`Backup "${f.name}" restaurado (${parsed.tracks.length} faixas).`);
          } else {
            const bundle = detectAndParseDJFile(text, f.name);
            mergeImportedTracks(bundle.tracks, bundle.playlists, bundle.sourceLabel, replaceLibrary, bundle.sourceType);
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : `Falha ao ler ${f.name}.`);
        }
      }

      if (audioFiles.length > 0) {
        let matchedCount = 0;
        let analyzedCount = 0;
        let lastMatchedId: string | null = null;
        const createdTracks: Track[] = [];
        const createdMeta: Array<{ track: Track; analysis?: { rmsDb: number; bassRatio: number; dynamics: number; vocalRatio?: number } }> = [];
        const onlyDemo = tracks.length > 0 && tracks.every((t) => t.source === 'demo');
        const shouldReplaceAudioBase = Boolean(replaceLibrary) || onlyDemo;
        const searchableTracks = shouldReplaceAudioBase ? [] : tracks;

        for (const af of audioFiles) {
          const baseName = af.name.replace(AUDIO_EXT_RE, '');
          const normBase = normText(baseName);
          const found = searchableTracks.find((t) => {
            const fn = t.fullPath ? normText(t.fullPath.split(/[\\/]/).pop()?.replace(AUDIO_EXT_RE, '') || '') : '';
            return fn === normBase || normText(t.title) === normBase || normBase.includes(normText(t.title));
          });

          if (found) {
            const res = await attachAudioToTrack(found.id, af, { silent: audioFiles.length > 1 });
            if (res) analyzedCount++;
            matchedCount++;
            lastMatchedId = found.id;
          } else {
            const parts = baseName.split(/\s+[-–—]\s+/);
            const newId = makeUid('aud');
            const res = await attachAudioToTrack(newId, af, { silent: true });
            if (res) analyzedCount++;
            const tags = res?.tags;
            const fallbackArtist = parts.length >= 2 ? parts[0].trim() : 'Áudio Local';
            const fallbackTitle = parts.length >= 2 ? parts.slice(1).join(' - ').trim() : baseName;
            const newTrack: Track = {
              id: newId,
              artist: tags?.artist || fallbackArtist,
              title: tags?.title || fallbackTitle,
              bpm: res?.finalBpm || 0,
              openKey: res?.finalKey || null,
              color: 0,
              genre: tags?.genre || '',
              label: tags?.label || '',
              comment: tags?.comment || '',
              playtime: res && res.durationSec > 0 ? Math.round(res.durationSec) : 0,
              stars: 0,
              energy: res ? res.analysis.energy : tags?.energy || 3,
              vibes: res?.suggestedVibes && res.suggestedVibes.length > 0 ? res.suggestedVibes : undefined,
              isStem: /\.stem\./i.test(af.name),
              fullPath: af.name,
              locKey: '',
              cues: res ? res.analysis.suggestedCues : [],
              source: 'manual',
            };
            createdTracks.push(newTrack);
            createdMeta.push({ track: newTrack, analysis: res?.summary });
            lastMatchedId = newId;
          }
        }

        // Refine batch auto-vibes using the batch's own median BPM for accurate relative calibration
        if (createdTracks.length > 1) {
          const batchBpms = createdTracks
            .map((t) => t.bpm)
            .filter((b) => b >= 60 && b <= 220)
            .sort((a, b) => a - b);
          if (batchBpms.length > 0) {
            const batchMedianBpm = batchBpms[Math.floor(batchBpms.length / 2)];
            createdMeta.forEach(({ track, analysis }) => {
              const fromComment = track.comment ? extractVibesFromComment(track.comment) : [];
              if (fromComment.length === 0) {
                const refined = suggestAutoVibeTags(track, { referenceBpm: batchMedianBpm, analysis });
                if (refined.length > 0) track.vibes = refined;
              }
            });
          }
        }

        if (createdTracks.length > 0) {
          const batchBpms = createdTracks
            .map((t) => t.bpm)
            .filter((b) => b >= 60 && b <= 220)
            .sort((a, b) => a - b);
          const medianBpm = batchBpms.length > 0 ? Math.round(batchBpms[Math.floor(batchBpms.length / 2)]) : 0;

          if (shouldReplaceAudioBase) {
            setTracks(createdTracks);
            setPlaylists([]);
            setSetlist([]);
            setSelectedTrackIds(new Set());
            setPlaylistFilter('__ALL__');
            setPrefs((p) => ({
              ...p,
              sourceName: `Áudio Local (${createdTracks.length} faixas)`,
              ...(medianBpm > 0 ? { targetBpm: medianBpm } : {}),
            }));
          } else {
            setTracks((prev) => [...createdTracks, ...prev]);
          }
        }
        if (lastMatchedId) setActiveDeckTrackId(lastMatchedId);
        showToast(
          `${audioFiles.length} áudio(s) carregado(s) (${matchedCount} vinculado(s), ${analyzedCount} analisado(s) com BPM, Key, Energia, Hot Cues e Auto-Vibe).`
        );
      }
    },
    [tracks, mergeImportedTracks, attachAudioToTrack, showToast]
  );

  const addTracksToSet = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      setSetlist((prev) => [
        ...prev,
        ...ids.map((trackId) => ({
          uid: makeUid('set'),
          trackId,
          customNote: '',
          transpose: 0,
          tested: false,
        })),
      ]);
      showToast(`${ids.length} faixa${ids.length === 1 ? '' : 's'} adicionada${ids.length === 1 ? '' : 's'} ao setlist.`);
    },
    [showToast]
  );

  const reorderSetlist = useCallback((fromIdx: number, toIdx: number) => {
    setSetlist((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      if (!moved) return prev;
      next.splice(toIdx, 0, moved);
      return next;
    });
  }, []);

  const handleSaveSnapshot = useCallback(
    async (customName?: string) => {
      const name = (customName || `${prefs.setTitle || 'Set'} (${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})`).trim();
      if (user && user.emailVerified) {
        try {
          const created = await createCloudVersionSnapshot(
            user.uid,
            prefs,
            name,
            scorecard.fluency,
            setlist,
            trackMap
          );
          const refreshed = await fetchCloudSets(user.uid);
          setCloudVersions(refreshed.versions);
          showToast(`Versão "${created.name}" salva na nuvem.`);
          return;
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Falha na nuvem; salvando localmente.');
        }
      }

      const localSnap: SetVersion = {
        id: makeUid('ver'),
        name,
        savedAt: new Date().toISOString(),
        fluency: scorecard.fluency,
        targetBpm: prefs.targetBpm,
        trackCount: setlist.length,
        items: setlist.map((it) => ({ ...it })),
        source: 'local',
      };
      setLocalVersions((prev) => [localSnap, ...prev].slice(0, 30));
      showToast(`Versão "${name}" salva localmente.`);
    },
    [user, prefs, scorecard.fluency, setlist, trackMap, showToast]
  );

  const handleRestoreVersion = useCallback(
    (version: SetVersion) => {
      pushUndo(setlist);
      const cloudMatch = cloudVersions.find((v) => v.id === version.id && version.source === 'cloud');
      if (cloudMatch) {
        const items = hydrateCloudItemsIntoLibrary(cloudMatch.cloudItems);
        setSetlist(items);
      } else {
        setSetlist(version.items.filter((it) => trackMap.has(it.trackId)));
      }
      setPrefs((p) => ({ ...p, targetBpm: version.targetBpm || p.targetBpm }));
      showToast(`Versão "${version.name}" carregada.`, {
        actionLabel: 'Desfazer',
        onAction: performUndo,
      });
    },
    [pushUndo, setlist, cloudVersions, hydrateCloudItemsIntoLibrary, trackMap, performUndo, showToast]
  );

  const handleDeleteVersion = useCallback(
    async (version: SetVersion) => {
      if (version.source === 'cloud' && user) {
        await deleteCloudSet(user.uid, version.id);
        setCloudVersions((prev) => prev.filter((v) => v.id !== version.id));
      } else {
        setLocalVersions((prev) => prev.filter((v) => v.id !== version.id));
      }
      showToast(`Versão "${version.name}" excluída.`);
    },
    [user, showToast]
  );

  const activePlaylistTracks = useMemo(() => {
    if (playlistFilter === '__ALL__') return tracks;
    const pl = playlists.find((p) => p.id === playlistFilter);
    if (!pl) return tracks;
    const ids = new Set(pl.trackIds);
    return tracks.filter((t) => ids.has(t.id));
  }, [tracks, playlists, playlistFilter]);

  const filteredTracksForCuration = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activePlaylistTracks.filter((t) => {
      if (q) {
        const hay = `${t.title} ${t.artist} ${t.genre} ${t.label} ${t.comment} ${(t.vibes || []).join(' ')} ${t.openKey || ''} ${formatKey(t.openKey, prefs.notation)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const acoustic = calculateAcousticState(t, prefs.targetBpm, prefs.keyLock, 0);
      if (compatFilter === 'EXACT_KEY' && acoustic.effectiveKey !== prefs.selectedKey) return false;
      const rel = acoustic.effectiveKey
        ? evaluatePairRelation(prefs.selectedKey, acoustic.effectiveKey)
        : { zone: 'red' as const };
      if (compatFilter === 'COMPAT_ALL' && rel.zone === 'red') return false;
      if (compatFilter === 'COMPAT_GREEN' && rel.zone !== 'green') return false;
      return true;
    });
  }, [
    activePlaylistTracks,
    searchQuery,
    prefs.notation,
    prefs.targetBpm,
    prefs.keyLock,
    prefs.selectedKey,
    compatFilter,
  ]);

  const hasDemoTracks = useMemo(() => tracks.some((t) => t.source === 'demo'), [tracks]);
  const activeDeckTrack = activeDeckTrackId ? trackMap.get(activeDeckTrackId) ?? null : null;
  const activeDeckAudio = activeDeckTrackId ? audioMap[activeDeckTrackId] ?? null : null;

  return (
    <div className="min-h-screen bg-[#0b0d11] text-slate-100 flex flex-col">
      <TopBar
        soundEnabled={prefs.sound}
        onToggleSound={() => setPrefs((p) => ({ ...p, sound: !p.sound }))}
        setupProfile={setupProfile}
        onChangeSetupProfile={handleChangeSetupProfile}
        notation={prefs.notation}
        onChangeNotation={(notation: NotationMode) => setPrefs((p) => ({ ...p, notation }))}
        onOpenImport={() => setImportModalOpen(true)}
        onOpenHarmonizer={() => setHarmonizerOpen(true)}
        onOpenCuration={() => setCurationOpen(true)}
        onOpenCreatorKit={() => setCreatorKitOpen(true)}
        user={user}
        cloudSyncStatus={cloudSyncStatus}
        onSignOut={() => {
          void signOutUser().then(() => showToast('Desconectado. Sua biblioteca local continua salva no navegador.'));
        }}
        onOpenVersions={() => setVersionsOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
      />

      {/* Explicação introdutória recolhível para amigos e iniciantes */}
      <StudioIntroBanner
        expanded={introExpanded}
        onToggle={toggleIntro}
        onOpenHelp={() => setHelpOpen(true)}
      />

      {/* Alternador de Painéis no Mobile (< lg) com alvos >= 44px */}
      <div
        className="lg:hidden sticky top-[56px] z-20 bg-[#0b0d11]/95 backdrop-blur-md border-b border-[#1f2533] px-3 py-2"
        role="tablist"
        aria-label="Painéis do estúdio"
      >
        <div className="grid grid-cols-3 gap-1.5 bg-[#121620] p-1 rounded-xl border border-[#1f2636]">
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === 'wheel'}
            onClick={() => setMobilePanel('wheel')}
            className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mobilePanel === 'wheel'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                : 'text-slate-400'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5" />
            Roda
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === 'library'}
            onClick={() => setMobilePanel('library')}
            className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mobilePanel === 'library'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                : 'text-slate-400'
            }`}
          >
            <Library className="w-3.5 h-3.5" />
            Faixas ({tracks.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === 'setlist'}
            onClick={() => setMobilePanel('setlist')}
            className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mobilePanel === 'setlist'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                : 'text-slate-400'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            Setlist ({setlist.length})
          </button>
        </div>
      </div>

      {/* Workspace Principal de 3 Colunas (1280px ajustado para dar folga à Biblioteca e Console) */}
      <main
        className={`flex-1 p-2.5 sm:p-3 lg:p-3.5 grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_384px] xl:grid-cols-[312px_minmax(0,1fr)_420px] gap-3 items-stretch ${
          activeDeckTrack && activeDeckAudio ? 'pb-36' : ''
        }`}
      >
        <div className={mobilePanel === 'wheel' ? 'block lg:block' : 'hidden lg:block'}>
          <HarmonicWheel
            selectedKey={prefs.selectedKey}
            notation={prefs.notation}
            targetBpm={prefs.targetBpm}
            keyLock={prefs.keyLock}
            traktorTint={prefs.traktorTint}
            showJourney={prefs.showJourney}
            setlist={setlist}
            trackMap={trackMap}
            onSelectKey={(selectedKey) => setPrefs((p) => ({ ...p, selectedKey }))}
            onChangeTargetBpm={(targetBpm) => setPrefs((p) => ({ ...p, targetBpm }))}
            onSyncSetBpm={() => {
              if (scorecard.avgBpm > 0) {
                setPrefs((p) => ({ ...p, targetBpm: Math.round(scorecard.avgBpm) }));
                showToast(`Target BPM ajustado para a média do set (${Math.round(scorecard.avgBpm)} BPM).`);
              }
            }}
            onToggleKeyLock={() => setPrefs((p) => ({ ...p, keyLock: !p.keyLock }))}
            onToggleTraktorTint={() => setPrefs((p) => ({ ...p, traktorTint: !p.traktorTint }))}
            onToggleJourney={() => setPrefs((p) => ({ ...p, showJourney: !p.showJourney }))}
            onAuditionKey={(k) => {
              const ok = playKeyTriad(k, prefs.sound);
              if (!ok) showToast('Ative o som no topo para ouvir os acordes da roda harmônica.');
            }}
            onChangeNotation={(notation: NotationMode) => setPrefs((p) => ({ ...p, notation }))}
          />
        </div>

        <div
          className={`${
            mobilePanel === 'library' ? 'block' : 'hidden lg:block'
          } h-[74vh] min-h-[560px] lg:h-auto lg:min-h-0 lg:relative`}
        >
          <LibraryExplorer
            tracks={tracks}
            playlists={playlists}
            selectedKey={prefs.selectedKey}
            notation={prefs.notation}
            setupProfile={setupProfile}
            targetBpm={prefs.targetBpm}
            keyLock={prefs.keyLock}
            traktorTint={prefs.traktorTint}
            sourceName={prefs.sourceName}
            selectedTrackIds={selectedTrackIds}
            searchQuery={searchQuery}
            playlistFilter={playlistFilter}
            compatFilter={compatFilter}
            sortMode={sortMode}
            audioMap={audioMap}
            activeDeckTrackId={activeDeckTrackId}
            analyzingTrackIds={analyzingTrackIds}
            batchLinkProgress={batchLinkProgress}
            onChangeSearch={setSearchQuery}
            onChangePlaylist={setPlaylistFilter}
            onChangeCompat={setCompatFilter}
            onChangeSort={setSortMode}
            onSelectKey={(selectedKey) => setPrefs((p) => ({ ...p, selectedKey }))}
            onToggleSelectTrack={(id) =>
              setSelectedTrackIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onSelectVisible={(ids) => setSelectedTrackIds(new Set(ids))}
            onClearSelection={() => setSelectedTrackIds(new Set())}
            onAddTracksToSet={addTracksToSet}
            onDeleteTracks={handleDeleteTracks}
            onClearDemoTracks={handleClearDemoTracks}
            onRestoreDemo={handleRestoreDemo}
            onEditTrack={setEditingTrack}
            onUpdateTracksEnergy={handleUpdateTracksEnergy}
            onToggleTracksVibe={handleToggleTracksVibe}
            onAutoTagVibes={handleAutoTagVibes}
            onAutoCuesMix={(ids) => void handleAutoCuesMix(ids)}
            onAnalyzeTrackAudio={(trackId) => void handleAnalyzeTrackAudio(trackId)}
            onOpenImportModal={() => setImportModalOpen(true)}
            onImportFiles={(files) => void handleImportFiles(files)}
            onLinkAudioFolder={(files) => void handleLinkAudioFolder(files)}
            onPickAudioFolderNative={handlePickAudioFolderNative}
            onAttachAudioForTrack={(trackId, file) => void attachAudioToTrack(trackId, file)}
            onOpenDeckForTrack={setActiveDeckTrackId}
            onCurateSelected={() => {
              setCurationInitialSource('selection');
              setCurationOpen(true);
            }}
            onOpenAiScan={() => setAiScanOpen(true)}
            onOpenCuration={() => {
              setCurationInitialSource(setlist.length > 0 ? 'setlist' : 'filtered');
              setCurationOpen(true);
            }}
            onOpenHarmonizer={() => setHarmonizerOpen(true)}
            onChangeSetupProfile={handleChangeSetupProfile}
          />
        </div>

        <div
          className={`${
            mobilePanel === 'setlist' ? 'block' : 'hidden lg:block'
          } h-[74vh] min-h-[560px] lg:h-auto lg:min-h-0 lg:relative`}
        >
          <SetlistTimeline
            setTitle={prefs.setTitle}
            setlist={setlist}
            trackMap={trackMap}
            scorecard={scorecard}
            targetBpm={prefs.targetBpm}
            keyLock={prefs.keyLock}
            notation={prefs.notation}
            setupProfile={setupProfile}
            audioMap={audioMap}
            onChangeSetTitle={(setTitle) => setPrefs((p) => ({ ...p, setTitle }))}
            onReorder={reorderSetlist}
            onRemoveItem={(uid) => setSetlist((prev) => prev.filter((it) => it.uid !== uid))}
            onClearSetlist={() => {
              pushUndo(setlist);
              setSetlist([]);
              showToast('Setlist limpo.', { actionLabel: 'Desfazer', onAction: performUndo });
            }}
            onUpdateTranspose={(uid, transpose) =>
              setSetlist((prev) => prev.map((it) => (it.uid === uid ? { ...it, transpose } : it)))
            }
            onToggleTested={(uid) =>
              setSetlist((prev) => prev.map((it) => (it.uid === uid ? { ...it, tested: !it.tested } : it)))
            }
            onUpdateNote={(uid, customNote) =>
              setSetlist((prev) => prev.map((it) => (it.uid === uid ? { ...it, customNote } : it)))
            }
            onAuditionPair={(keyA, keyB) => {
              const ok = playTransitionPair(keyA, keyB, prefs.sound);
              if (ok) {
                showToast(
                  `Ouvindo transição: ${formatKey(keyA, prefs.notation)} (esq.) → ${formatKey(keyB, prefs.notation)} (dir.)`
                );
              } else {
                showToast('Ative o som ou defina o tom (Key) nas duas faixas para ouvir a transição.');
              }
            }}
            onOpenDeck={setActiveDeckTrackId}
            onExportTraktorNML={() => {
              try {
                const res = exportSetlistTraktorNML(setlist, trackMap, prefs.setTitle);
                showToast(
                  `Traktor .nml exportado (${res.exportedCount} faixas, ${res.autoColoredCount} coloridas automaticamente + COMMENT atualizado).`
                );
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Erro ao exportar .nml do Traktor.');
              }
            }}
            onExportRekordboxXML={() => {
              try {
                const res = exportSetlistRekordboxXML(setlist, trackMap, prefs.setTitle, prefs.notation);
                showToast(`rekordbox .xml exportado (${res.exportedCount} faixas com Hot Cues, Loops, Camelot e cores).`);
                let hideGuide = false;
                try {
                  hideGuide = localStorage.getItem(RB_EXPORT_GUIDE_KEY) === 'true';
                } catch {
                  hideGuide = false;
                }
                if (!hideGuide) {
                  const incompatibleFormats: Array<{ title: string; ext: string }> = [];
                  let stemCount = 0;
                  for (const item of setlist) {
                    const tr = trackMap.get(item.trackId);
                    if (!tr) continue;
                    if (tr.isStem) stemCount++;
                    const pathToCheck = (tr.fullPath || tr.locKey || '').trim();
                    const extMatch = pathToCheck.match(/\.(flac|ogg|opus|wma|alac|m4a)$/i);
                    if (extMatch) {
                      incompatibleFormats.push({ title: tr.title, ext: extMatch[1].toLowerCase() });
                    }
                  }
                  setRbExportGuide({
                    open: true,
                    exportedCount: res.exportedCount,
                    placeholderPathCount: res.placeholderPathCount,
                    incompatibleFormats,
                    stemCount,
                  });
                }
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Erro ao exportar XML do rekordbox.');
              }
            }}
            onExportM3U8={() => {
              try {
                exportSetlistM3U8(setlist, trackMap, prefs.setTitle);
                showToast('Playlist universal .m3u8 exportada.');
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Erro ao exportar .m3u8.');
              }
            }}
            onExportCSV={() => {
              try {
                exportSetlistCSV(setlist, trackMap, prefs.targetBpm, prefs.keyLock, prefs.notation);
                showToast('Planilha de análise harmônica (.csv) exportada.');
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Erro ao exportar CSV.');
              }
            }}
            onCopyDJScript={() => {
              const txt = buildDJScriptText(
                setlist,
                trackMap,
                prefs.setTitle,
                prefs.djName,
                prefs.targetBpm,
                prefs.keyLock,
                prefs.notation
              );
              void navigator.clipboard
                .writeText(txt)
                .then(() => showToast('Roteiro de transições copiado para a área de transferência.'))
                .catch(() => showToast('Não foi possível acessar a área de transferência.'));
            }}
            onSaveSnapshot={() => void handleSaveSnapshot()}
            activeEnergyCurve={activeEnergyCurve}
            onOpenCreatorKit={() => setCreatorKitOpen(true)}
            onOpenVersions={() => setVersionsOpen(true)}
            onSuggestNext={(key, bpm) => {
              setPrefs((p) => ({
                ...p,
                selectedKey: key && OPEN_KEY_DATA[key] ? key : p.selectedKey,
                targetBpm: bpm && bpm > 0 ? bpm : p.targetBpm,
              }));
              setSearchQuery('');
              setCompatFilter('COMPAT_ALL');
              setSortMode('COMPAT');
              setMobilePanel('library');
              const parts: string[] = [];
              if (key) parts.push(formatKey(key, prefs.notation));
              if (bpm) parts.push(`${bpm} BPM`);
              showToast(
                parts.length > 0
                  ? `Biblioteca filtrada para próximas faixas compatíveis (${parts.join(' · ')}).`
                  : 'Biblioteca filtrada por compatibilidade harmônica.'
              );
            }}
          />
        </div>
      </main>

      {/* Deck de Áudio Local com Cue Points */}
      {activeDeckTrack && activeDeckAudio && (
        <LocalAudioDeck
          track={activeDeckTrack}
          audio={activeDeckAudio}
          targetBpm={prefs.targetBpm}
          keyLock={prefs.keyLock}
          notation={prefs.notation}
          isAnalyzing={analyzingTrackIds.has(activeDeckTrack.id)}
          isClassifying={classifyingTrackIds.has(activeDeckTrack.id)}
          onAnalyzeAudio={(trackId) => void handleAnalyzeTrackAudio(trackId)}
          onClassifyAudio={(trackId) => void handleClassifyTrackAudio(trackId)}
          onClose={() => setActiveDeckTrackId(null)}
        />
      )}

      {/* Modais */}
      <ImportModal
        isOpen={importModalOpen}
        setupProfile={setupProfile}
        hasDemoTracks={hasDemoTracks}
        totalTrackCount={tracks.length}
        onClose={() => setImportModalOpen(false)}
        onImportFiles={(files, replaceLibrary) => void handleImportFiles(files, replaceLibrary)}
        onOpenAiScan={() => setAiScanOpen(true)}
      />

      <RekordboxExportGuideModal
        isOpen={rbExportGuide.open}
        exportedCount={rbExportGuide.exportedCount}
        placeholderPathCount={rbExportGuide.placeholderPathCount}
        incompatibleFormats={rbExportGuide.incompatibleFormats}
        stemCount={rbExportGuide.stemCount}
        setupProfile={setupProfile}
        onClose={(dontShowAgain) => {
          if (dontShowAgain) {
            try {
              localStorage.setItem(RB_EXPORT_GUIDE_KEY, 'true');
            } catch {
              // Ignora erro de storage
            }
          }
          setRbExportGuide((g) => ({ ...g, open: false }));
        }}
      />

      <AiScreenshotModal
        isOpen={aiScanOpen}
        tracks={tracks}
        targetBpm={prefs.targetBpm}
        keyLock={prefs.keyLock}
        notation={prefs.notation}
        onClose={() => setAiScanOpen(false)}
        onApplyTracks={(newTracks, orderedIds, playlistName) => {
          pushUndo(setlist);
          const onlyDemo = tracks.length > 0 && tracks.every((t) => t.source === 'demo');
          if (onlyDemo && newTracks.length > 0) {
            setTracks(newTracks);
            const newPl: Playlist = { id: makeUid('pl'), name: playlistName, trackIds: orderedIds };
            setPlaylists([newPl]);
            setPlaylistFilter(newPl.id);
            setPrefs((p) => ({ ...p, sourceName: `Print IA: ${playlistName}` }));
          } else {
            if (newTracks.length > 0) {
              setTracks((prev) => [...prev, ...newTracks]);
            }
            const newPl: Playlist = { id: makeUid('pl'), name: playlistName, trackIds: orderedIds };
            setPlaylists((prev) => [...prev, newPl]);
          }
          setSetlist(
            orderedIds.map((trackId) => ({
              uid: makeUid('set'),
              trackId,
              customNote: '',
              transpose: 0,
              tested: false,
            }))
          );
          showToast(`${orderedIds.length} faixas carregadas no setlist.`, {
            actionLabel: 'Desfazer',
            onAction: performUndo,
          });
        }}
      />

      <HarmonizerModal
        isOpen={harmonizerOpen}
        setlist={setlist}
        selectedTracks={Array.from(selectedTrackIds)
          .map((id) => trackMap.get(id))
          .filter((t): t is Track => Boolean(t))}
        filteredTracks={filteredTracksForCuration}
        trackMap={trackMap}
        targetBpm={prefs.targetBpm}
        keyLock={prefs.keyLock}
        notation={prefs.notation}
        setupProfile={setupProfile}
        onClose={() => setHarmonizerOpen(false)}
        onApplyProposal={(items, energyCurve) => {
          pushUndo(setlist);
          setSetlist(items);
          setActiveEnergyCurve(energyCurve);
          showToast('Playlist harmonizada enviada para a Jornada.', {
            actionLabel: 'Desfazer',
            onAction: performUndo,
          });
        }}
      />

      <CurationModal
        isOpen={curationOpen}
        initialSource={curationInitialSource}
        setlistTracks={setlist.map((i) => trackMap.get(i.trackId)).filter((t): t is Track => Boolean(t))}
        playlistTracks={activePlaylistTracks}
        selectedTracks={Array.from(selectedTrackIds)
          .map((id) => trackMap.get(id))
          .filter((t): t is Track => Boolean(t))}
        filteredTracks={filteredTracksForCuration}
        trackMap={trackMap}
        targetBpm={prefs.targetBpm}
        keyLock={prefs.keyLock}
        notation={prefs.notation}
        onClose={() => setCurationOpen(false)}
        onApplyToSet={(items) => {
          pushUndo(setlist);
          setSetlist(items);
          showToast(`Set curado carregado (${items.length} faixas).`, {
            actionLabel: 'Desfazer',
            onAction: performUndo,
          });
        }}
        onSaveAsPlaylist={(name, trackIds) => {
          const pl: Playlist = { id: makeUid('pl'), name, trackIds };
          setPlaylists((prev) => [...prev, pl]);
          setPlaylistFilter(pl.id);
          showToast(`Pasta "${name}" salva na biblioteca.`);
        }}
      />

      <CreatorKitModal
        isOpen={creatorKitOpen}
        djName={prefs.djName}
        setTitle={prefs.setTitle}
        setlist={setlist}
        trackMap={trackMap}
        scorecard={scorecard}
        notation={prefs.notation}
        onChangeDjName={(djName) => setPrefs((p) => ({ ...p, djName }))}
        onChangeSetTitle={(setTitle) => setPrefs((p) => ({ ...p, setTitle }))}
        onClose={() => setCreatorKitOpen(false)}
      />

      <VersionsCloudModal
        isOpen={versionsOpen}
        user={user}
        localVersions={localVersions}
        cloudVersions={cloudVersions}
        cloudPacks={cloudPacks}
        activeSetCount={setlist.length}
        currentLibraryCount={filteredTracksForCuration.length}
        onClose={() => setVersionsOpen(false)}
        onSignIn={() => {
          void signInWithGoogle()
            .then((u) => showToast(`Conectado como ${u.displayName || u.email}.`))
            .catch(() => showToast('Login com Google cancelado.'));
        }}
        onSaveVersion={(name) => void handleSaveSnapshot(name)}
        onRestoreVersion={handleRestoreVersion}
        onDeleteVersion={(v) => void handleDeleteVersion(v)}
        onUploadLibraryPack={(name) => {
          if (!user) return;
          void saveCloudLibraryPack(user.uid, prefs, name, 'curated', filteredTracksForCuration)
            .then((pack) => {
              setCloudPacks((prev) => [pack, ...prev]);
              showToast(`Pasta "${pack.name}" (${pack.trackCount} faixas) sincronizada na nuvem.`);
            })
            .catch((err) => showToast(err instanceof Error ? err.message : 'Falha ao enviar pasta para a nuvem.'));
        }}
        onLoadCloudPack={(pack) => {
          mergeImportedTracks(
            pack.tracks,
            [{ id: makeUid('pl'), name: pack.name, trackIds: pack.tracks.map((t) => t.id) }],
            `Pasta da Nuvem: ${pack.name}`
          );
        }}
        onDeleteCloudPack={(packId) => {
          if (!user) return;
          void deleteCloudLibraryPack(user.uid, packId).then(() => {
            setCloudPacks((prev) => prev.filter((p) => p.id !== packId));
            showToast('Pasta removida da nuvem.');
          });
        }}
        onExportBackupJSON={() => {
          exportFullBackupJSON({
            djName: prefs.djName,
            setTitle: prefs.setTitle,
            selectedKey: prefs.selectedKey,
            targetBpm: prefs.targetBpm,
            notation: prefs.notation,
            tracks,
            playlists,
            setlist,
            versions: localVersions,
          });
          showToast('Backup completo em JSON exportado.');
        }}
        onImportBackupJSON={(f) => void handleImportFiles([f])}
        onResetDemo={() => {
          void wipeLocalLibraryState();
          setTracks(DEMO_TRACKS);
          setPlaylists(DEMO_PLAYLISTS);
          setSetlist(DEMO_INITIAL_SETLIST);
          setLocalVersions([]);
          setSelectedTrackIds(new Set());
          setPlaylistFilter('__ALL__');
          setPrefs(DEFAULT_PREFS);
          showToast('Estúdio restaurado para a Biblioteca Demo.');
        }}
      />

      <TrackEditModal
        track={editingTrack}
        setupProfile={setupProfile}
        onClose={() => setEditingTrack(null)}
        onSave={(updated) => {
          setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          showToast(`Faixa "${updated.title}" atualizada.`);
        }}
        onDelete={(trackId) => handleDeleteTracks([trackId])}
      />

      <HelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Notificação Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-md studio-elevated rounded-xl px-4 py-3 shadow-2xl border border-sky-500/30 flex items-center gap-3 text-xs text-slate-100"
        >
          <span className="leading-snug">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {toast.actionLabel === 'Desfazer' && <Undo2 className="w-3 h-3" />}
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
