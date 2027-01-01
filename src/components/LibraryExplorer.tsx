import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Camera,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Download,
  Edit3,
  FileAudio,
  FolderSearch,
  Headphones,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  VIBE_TAGS,
  type LocalAudioAttachment,
  type NotationMode,
  type Playlist,
  type SetupProfile,
  type Track,
  type VibeTag,
} from '../types';
import {
  calculateAcousticState,
  energyOf,
  evaluatePairRelation,
  formatDuration,
  formatKey,
  formatKeySecondary,
  formatTrackProvenance,
  getKeyColor,
  resolveTrackTraktorColor,
} from '../lib/harmonicEngine';

export type CompatFilter = 'ALL' | 'COMPAT_ALL' | 'COMPAT_GREEN' | 'EXACT_KEY';
export type SortMode = 'COMPAT' | 'BPM_ASC' | 'BPM_DESC' | 'KEY_ASC' | 'ENERGY_DESC' | 'ARTIST_ASC';

export interface BatchLinkProgress {
  current: number;
  total: number;
  fileName: string;
}

interface LibraryExplorerProps {
  tracks: Track[];
  playlists: Playlist[];
  selectedKey: string;
  notation: NotationMode;
  setupProfile: SetupProfile;
  targetBpm: number;
  keyLock: boolean;
  traktorTint: boolean;
  sourceName: string;
  selectedTrackIds: Set<string>;
  searchQuery: string;
  playlistFilter: string;
  compatFilter: CompatFilter;
  sortMode: SortMode;
  audioMap: Record<string, LocalAudioAttachment>;
  activeDeckTrackId: string | null;
  analyzingTrackIds: Set<string>;
  batchLinkProgress: BatchLinkProgress | null;
  onChangeSearch: (q: string) => void;
  onChangePlaylist: (id: string) => void;
  onChangeCompat: (c: CompatFilter) => void;
  onChangeSort: (s: SortMode) => void;
  onSelectKey: (openKey: string) => void;
  onToggleSelectTrack: (id: string) => void;
  onSelectVisible: (ids: string[]) => void;
  onClearSelection: () => void;
  onAddTracksToSet: (ids: string[]) => void;
  onDeleteTracks: (ids: string[]) => void;
  onClearDemoTracks: () => void;
  onRestoreDemo: () => void;
  onEditTrack: (track: Track) => void;
  onUpdateTracksEnergy: (trackIds: string[], energy: number) => void;
  onToggleTracksVibe: (trackIds: string[], vibe: VibeTag) => void;
  onAutoTagVibes: (trackIds: string[]) => void;
  onAutoCuesMix: (trackIds: string[]) => void;
  onAnalyzeTrackAudio: (trackId: string) => void;
  onOpenImportModal: () => void;
  onImportFiles: (files: FileList | File[]) => void;
  onLinkAudioFolder: (files: FileList | File[]) => void;
  onPickAudioFolderNative?: () => Promise<boolean>;
  onAttachAudioForTrack: (trackId: string, file: File) => void;
  onOpenDeckForTrack: (trackId: string) => void;
  onCurateSelected: () => void;
  onOpenAiScan: () => void;
  onOpenCuration: () => void;
  onOpenHarmonizer: () => void;
  onChangeSetupProfile: (profile: SetupProfile) => void;
}

const PROFILES: Array<{ value: SetupProfile; label: string; hint: string }> = [
  { value: 'traktor', label: 'Traktor', hint: 'Traktor Pro 4 · Open Key + Stems + Key Shift + .nml' },
  { value: 'rekordbox', label: 'rekordbox', hint: 'rekordbox / DDJ · Camelot + Hot Cues A–H + .xml' },
  { value: 'cdj', label: 'CDJ / XDJ', hint: 'Pioneer CDJ/XDJ (USB) · Camelot + Master Tempo (sem Stems/Key Shift)' },
];

const ENERGY_LEVELS = [1, 2, 3, 4, 5] as const;

const ENERGY_BADGE_CLASSES: Record<number, string> = {
  1: 'bg-slate-500/15 border-slate-500/35 text-slate-300',
  2: 'bg-sky-500/15 border-sky-500/35 text-sky-300',
  3: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
  4: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
  5: 'bg-rose-500/15 border-rose-500/35 text-rose-300',
};

const VIBE_BADGE_CLASSES: Record<VibeTag, string> = {
  'Warm-up': 'bg-sky-500/15 border-sky-400/35 text-sky-200',
  Groove: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200',
  Vocal: 'bg-violet-500/15 border-violet-400/35 text-violet-200',
  'Peak/Drop': 'bg-rose-500/15 border-rose-400/35 text-rose-200',
  Reset: 'bg-amber-500/15 border-amber-400/35 text-amber-200',
};

const PAGE_SIZE = 150;

export const LibraryExplorer: React.FC<LibraryExplorerProps> = ({
  tracks,
  playlists,
  selectedKey,
  notation,
  setupProfile,
  targetBpm,
  keyLock,
  traktorTint,
  sourceName,
  selectedTrackIds,
  searchQuery,
  playlistFilter,
  compatFilter,
  sortMode,
  audioMap,
  activeDeckTrackId,
  analyzingTrackIds,
  batchLinkProgress,
  onChangeSearch,
  onChangePlaylist,
  onChangeCompat,
  onChangeSort,
  onSelectKey,
  onToggleSelectTrack,
  onSelectVisible,
  onClearSelection,
  onAddTracksToSet,
  onDeleteTracks,
  onClearDemoTracks,
  onRestoreDemo,
  onEditTrack,
  onUpdateTracksEnergy,
  onToggleTracksVibe,
  onAutoTagVibes,
  onAutoCuesMix,
  onAnalyzeTrackAudio,
  onOpenImportModal,
  onImportFiles,
  onLinkAudioFolder,
  onPickAudioFolderNative,
  onAttachAudioForTrack,
  onOpenDeckForTrack,
  onCurateSelected,
  onOpenAiScan,
  onOpenCuration,
  onOpenHarmonizer,
  onChangeSetupProfile,
}) => {
  const [page, setPage] = useState(0);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const audioAttachInputRef = useRef<HTMLInputElement>(null);
  const folderAttachInputRef = useRef<HTMLInputElement>(null);
  const [attachingTrackId, setAttachingTrackId] = useState<string | null>(null);
  const [energyPickerTrackId, setEnergyPickerTrackId] = useState<string | null>(null);
  const [vibePickerTrackId, setVibePickerTrackId] = useState<string | null>(null);

  const demoCount = useMemo(() => tracks.filter((t) => t.source === 'demo').length, [tracks]);

  const activePlaylistSet = useMemo(() => {
    if (playlistFilter === '__ALL__') return null;
    const pl = playlists.find((p) => p.id === playlistFilter);
    return pl ? new Set(pl.trackIds) : null;
  }, [playlistFilter, playlists]);

  const enriched = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const out = [];

    for (const track of tracks) {
      if (activePlaylistSet && !activePlaylistSet.has(track.id)) continue;
      if (q) {
        const hay = `${track.title} ${track.artist} ${track.genre} ${track.label} ${track.comment} ${(track.vibes || []).join(' ')} ${track.openKey || ''} ${formatKey(track.openKey, notation)}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const acoustic = calculateAcousticState(track, targetBpm, keyLock, 0);
      if (compatFilter === 'EXACT_KEY' && acoustic.effectiveKey !== selectedKey) continue;
      const rel = acoustic.effectiveKey
        ? evaluatePairRelation(selectedKey, acoustic.effectiveKey)
        : { zone: 'red' as const, label: 'Sem Key', tag: '—', score: 0, advice: '' };
      if (compatFilter === 'COMPAT_ALL' && rel.zone === 'red') continue;
      if (compatFilter === 'COMPAT_GREEN' && rel.zone !== 'green') continue;

      out.push({ track, acoustic, rel });
    }

    const zoneWeight = { green: 1, yellow: 2, red: 3 };
    out.sort((a, b) => {
      switch (sortMode) {
        case 'COMPAT':
          return zoneWeight[a.rel.zone] !== zoneWeight[b.rel.zone]
            ? zoneWeight[a.rel.zone] - zoneWeight[b.rel.zone]
            : Math.abs(a.acoustic.deltaPct) - Math.abs(b.acoustic.deltaPct);
        case 'BPM_ASC':
          return a.track.bpm - b.track.bpm;
        case 'BPM_DESC':
          return b.track.bpm - a.track.bpm;
        case 'KEY_ASC':
          return (a.acoustic.effectiveKey || '99').localeCompare(b.acoustic.effectiveKey || '99', undefined, {
            numeric: true,
          });
        case 'ENERGY_DESC':
          return energyOf(b.track) - energyOf(a.track);
        case 'ARTIST_ASC':
          return a.track.artist.localeCompare(b.track.artist);
        default:
          return 0;
      }
    });

    return out;
  }, [tracks, activePlaylistSet, searchQuery, targetBpm, keyLock, compatFilter, selectedKey, sortMode, notation]);

  const maxPage = Math.max(0, Math.ceil(enriched.length / PAGE_SIZE) - 1);
  const safePage = Math.min(page, maxPage);
  const startIdx = safePage * PAGE_SIZE;
  const pageSlice = enriched.slice(startIdx, startIdx + PAGE_SIZE);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  const triggerAttachAudio = (trackId: string) => {
    setAttachingTrackId(trackId);
    audioAttachInputRef.current?.click();
  };

  const triggerFolderLink = () => {
    if (onPickAudioFolderNative) {
      void onPickAudioFolderNative().then((handled) => {
        if (!handled) folderAttachInputRef.current?.click();
      });
    } else {
      folderAttachInputRef.current?.click();
    }
  };

  return (
    <section
      className="studio-surface rounded-xl flex flex-col h-full w-full relative lg:absolute lg:inset-0 overflow-hidden"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingFiles(true);
        }
      }}
      onDragLeave={() => setIsDraggingFiles(false)}
      onDrop={handleDrop}
    >
      {/* Overlay de Arrastar Arquivos */}
      {isDraggingFiles && (
        <div className="absolute inset-0 z-20 bg-[#0b0d11]/90 border-2 border-dashed border-sky-400 rounded-xl flex flex-col items-center justify-center gap-2 pointer-events-none px-6 text-center">
          <Upload className="w-8 h-8 text-sky-400" />
          <p className="text-sm font-semibold text-slate-100">
            Solte aqui seu rekordbox .xml, Traktor .nml, VirtualDJ .xml, .m3u8, .csv, .json ou arquivos de áudio
          </p>
        </div>
      )}

      {/* Input oculto para anexar áudio individual */}
      <input
        ref={audioAttachInputRef}
        type="file"
        accept="audio/*"
        aria-label="Anexar arquivo de áudio local"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && attachingTrackId) onAttachAudioForTrack(attachingTrackId, f);
          setAttachingTrackId(null);
          e.target.value = '';
        }}
      />

      {/* Input oculto para vincular pasta de áudios em lote pelo path da playlist */}
      <input
        ref={folderAttachInputRef}
        type="file"
        multiple
        accept="audio/*"
        aria-label="Vincular pasta de áudios em lote"
        className="hidden"
        {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onLinkAudioFolder(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Cabeçalho do Painel */}
      <div className="px-3.5 py-2.5 border-b border-[#1f2533] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Biblioteca de Faixas
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {enriched.length} / {tracks.length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate max-w-[260px]">{sourceName}</p>
          </div>

          {/* Perfil do Setup (Traktor / rekordbox / CDJ) */}
          <div
            className="flex items-center bg-[#0b0d11] border border-[#232938] rounded-lg p-0.5"
            role="group"
            aria-label="Perfil do equipamento DJ"
          >
            {PROFILES.map((p) => (
              <button
                key={p.value}
                type="button"
                title={p.hint}
                aria-pressed={setupProfile === p.value}
                onClick={() => onChangeSetupProfile(p.value)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  setupProfile === p.value
                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/35'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenAiScan}
            title="Ler print de playlist com IA"
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#273044] text-slate-200 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Ler Print (IA)</span>
          </button>
          <button
            type="button"
            onClick={onOpenImportModal}
            title="Importar biblioteca ou áudios do computador"
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#273044] text-slate-200 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Importar do PC</span>
          </button>
          {tracks.length > 0 && (
            <button
              type="button"
              disabled={Boolean(batchLinkProgress)}
              onClick={triggerFolderLink}
              title={
                selectedTrackIds.size > 0
                  ? `Vincular áudios locais apenas das ${selectedTrackIds.size} faixa(s) selecionada(s) a partir da sua pasta de músicas (100% local, sem upload)`
                  : 'Escolher uma pasta local de músicas para vincular e analisar em lote pelo caminho (path) da playlist (100% local, sem upload)'
              }
              className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-sky-400/30 text-slate-200 text-xs font-medium disabled:opacity-50 whitespace-nowrap transition-colors cursor-pointer"
            >
              {batchLinkProgress ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
              ) : (
                <FolderSearch className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              )}
              <span>
                Vincular Pasta
                {selectedTrackIds.size > 0 ? ` (${selectedTrackIds.size})` : ''}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCuration}
            title="Gerar Smartlist equilibrada (anti-repetição de artista e tom)"
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#273044] text-slate-200 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Smartlist</span>
          </button>
          <button
            type="button"
            onClick={onOpenHarmonizer}
            title="Auto-Harmonizador e Curva de Energia (já envia harmonizado para a Jornada)"
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-emerald-400/35 text-slate-100 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Harmonizar</span>
          </button>
          <button
            type="button"
            disabled={selectedTrackIds.size === 0 && enriched.length === 0}
            onClick={() =>
              onAddTracksToSet(
                selectedTrackIds.size > 0
                  ? Array.from(selectedTrackIds)
                  : enriched.map((r) => r.track.id)
              )
            }
            title={
              selectedTrackIds.size > 0
                ? `Transferir ${selectedTrackIds.size} faixa(s) selecionada(s) para a Jornada Harmônica`
                : 'Transferir faixas filtradas para a Jornada Harmônica'
            }
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#273044] text-slate-200 text-xs font-medium disabled:opacity-40 whitespace-nowrap transition-colors cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Transferir p/ Jornada
              {selectedTrackIds.size > 0 ? ` (${selectedTrackIds.size})` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Progresso de Vinculação e Análise em Lote */}
      {batchLinkProgress && (
        <div className="px-3.5 py-2 bg-sky-500/10 border-b border-sky-500/25 flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 text-sky-200 min-w-0">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
            <span className="truncate">
              Vinculando e analisando ({batchLinkProgress.current}/{batchLinkProgress.total}):{' '}
              <strong className="font-medium text-slate-100">{batchLinkProgress.fileName}</strong>
            </span>
          </span>
          <span className="font-mono text-[11px] text-sky-300 tabular-nums shrink-0">
            {Math.round((batchLinkProgress.current / Math.max(1, batchLinkProgress.total)) * 100)}%
          </span>
        </div>
      )}

      {/* Faixa de Aviso do Modo Demo com Limpeza em 1 Clique */}
      {demoCount > 0 && (
        <div className="px-3.5 py-2 bg-amber-500/10 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-amber-200/95 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              <strong>Modo Demo:</strong> {demoCount} faixa{demoCount === 1 ? '' : 's'} de exemplo para testar.
            </span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onClearDemoTracks}
              className="min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Limpar exemplos
            </button>
          </div>
        </div>
      )}

      {/* Barra de Filtros (2 linhas limpas abaixo de xl para zero truncamento em 1280px) */}
      <div className="px-3 py-2 border-b border-[#1f2533] bg-[#0e1118]/70 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              onChangeSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Buscar faixa, artista, Key (8A, 1m), gênero..."
            className="studio-input w-full min-h-[44px] sm:min-h-0 pl-8 pr-8 py-1.5 rounded-md text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch('')}
              aria-label="Limpar busca"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          <select
            value={playlistFilter}
            onChange={(e) => {
              onChangePlaylist(e.target.value);
              setPage(0);
            }}
            aria-label="Filtrar por playlist"
            className="studio-input min-h-[44px] sm:min-h-0 px-2 py-1.5 rounded-md text-xs w-full"
          >
            <option value="__ALL__">Todas as Pastas ({tracks.length})</option>
            {playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.trackIds.length})
              </option>
            ))}
          </select>

          <select
            value={compatFilter}
            onChange={(e) => {
              onChangeCompat(e.target.value as CompatFilter);
              setPage(0);
            }}
            aria-label="Filtrar por compatibilidade harmônica"
            className="studio-input min-h-[44px] sm:min-h-0 px-2 py-1.5 rounded-md text-xs w-full"
          >
            <option value="ALL">Todos os Tons</option>
            <option value="COMPAT_ALL">Compatíveis</option>
            <option value="COMPAT_GREEN">Só Zona Verde</option>
            <option value="EXACT_KEY">Exato ({formatKey(selectedKey, notation)})</option>
          </select>

          <select
            value={sortMode}
            onChange={(e) => onChangeSort(e.target.value as SortMode)}
            aria-label="Ordenar faixas"
            className="studio-input min-h-[44px] sm:min-h-0 px-2 py-1.5 rounded-md text-xs w-full"
          >
            <option value="COMPAT">Melhor Encaixe</option>
            <option value="BPM_ASC">BPM ↑</option>
            <option value="BPM_DESC">BPM ↓</option>
            <option value="KEY_ASC">Ordem de Key</option>
            <option value="ENERGY_DESC">Energia ↓</option>
            <option value="ARTIST_ASC">Artista A–Z</option>
          </select>
        </div>
      </div>

      {/* Barra de Seleção em Lote */}
      {selectedTrackIds.size > 0 && (
        <div className="px-3.5 py-2 bg-sky-500/10 border-b border-sky-500/25 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-sky-300 tabular-nums">
              {selectedTrackIds.size} faixa{selectedTrackIds.size === 1 ? '' : 's'} selecionada
              {selectedTrackIds.size === 1 ? '' : 's'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onAddTracksToSet(Array.from(selectedTrackIds))}
                className="min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
              >
                Transferir p/ Jornada
              </button>
              <button
                type="button"
                onClick={onCurateSelected}
                className="min-h-[36px] sm:min-h-0 px-2.5 py-1 rounded-md bg-[#161b24] hover:bg-[#1f2636] border border-[#2a3346] text-slate-200 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                Smartlist
              </button>
              <button
                type="button"
                onClick={() => onDeleteTracks(Array.from(selectedTrackIds))}
                className="min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Remover
              </button>
              <button
                type="button"
                onClick={onClearSelection}
                className="min-h-[36px] sm:min-h-0 px-2 py-1 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Desmarcar
              </button>
            </div>
          </div>

          {/* Edição em lote: Energia (E1–E5) + Vibe/Função */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 border-t border-sky-500/15 text-[11px]">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-0.5">Energia:</span>
              {ENERGY_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onUpdateTracksEnergy(Array.from(selectedTrackIds), lvl)}
                  title={`Definir E${lvl} para ${selectedTrackIds.size} faixa(s)`}
                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold hover:brightness-125 transition cursor-pointer ${ENERGY_BADGE_CLASSES[lvl]}`}
                >
                  E{lvl}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-0.5">Vibe:</span>
              {VIBE_TAGS.map((vibe) => (
                <button
                  key={vibe}
                  type="button"
                  onClick={() => onToggleTracksVibe(Array.from(selectedTrackIds), vibe)}
                  title={`Alternar tag "${vibe}" nas faixas selecionadas`}
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-medium hover:brightness-125 transition cursor-pointer ${VIBE_BADGE_CLASSES[vibe]}`}
                >
                  {vibe}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onAutoTagVibes(Array.from(selectedTrackIds))}
                title="Sugerir tags de Vibe automaticamente (Energia + BPM relativo + Web Audio / calibração Psytrance)"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-[10px] font-semibold transition cursor-pointer"
              >
                <Sparkles className="w-2.5 h-2.5" />
                Auto-Vibe
              </button>
              <button
                type="button"
                onClick={() => onAutoCuesMix(Array.from(selectedTrackIds))}
                title="Gerar Hot Cues de mixagem (Mix-In 1º Kick, Drop, Mix-Out, Fim Mix) nas faixas sem cues manuais"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-[10px] font-semibold transition cursor-pointer"
              >
                <Crosshair className="w-2.5 h-2.5" />
                Auto-Cues Mix
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista de Faixas: Cards no Mobile (< md) + Tabela Compacta sem Overflow no Desktop (>= md) */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        {pageSlice.length === 0 ? (
          <div className="py-14 text-center px-6 flex flex-col items-center justify-center gap-3">
            <p className="text-sm font-medium text-slate-200">
              {tracks.length === 0
                ? 'Sua biblioteca está limpa e pronta para receber suas faixas'
                : 'Nenhuma faixa encontrada para os filtros atuais'}
            </p>
            <p className="text-xs text-slate-400 max-w-sm">
              {tracks.length === 0
                ? 'Importe seu rekordbox.xml, collection.nml do Traktor, arquivos de áudio locais ou restaure a biblioteca de exemplo quando quiser.'
                : 'Tente limpar a busca ou mudar o filtro de compatibilidade harmônica acima.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={onOpenImportModal}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importar Biblioteca
              </button>
              {tracks.length === 0 && (
                <button
                  type="button"
                  onClick={onRestoreDemo}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161b24] hover:bg-[#1f2636] border border-[#2a3346] text-slate-200 text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Carregar 16 exemplos
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Visão Mobile: Cards empilhados com alvos de toque >= 44px */}
            <div className="md:hidden divide-y divide-[#1a1f2c]">
              {pageSlice.map(({ track, acoustic, rel }) => {
                const isSelected = selectedTrackIds.has(track.id);
                const tc = resolveTrackTraktorColor(track);
                const hasAudio = Boolean(audioMap[track.id]);
                const isAnalyzing = analyzingTrackIds.has(track.id);
                const isPlayingDeck = activeDeckTrackId === track.id;
                const ek = acoustic.effectiveKey;
                const trackEnergy = energyOf(track);
                const trackVibes = track.vibes || [];
                const isEnergyOpen = energyPickerTrackId === track.id;
                const isVibeOpen = vibePickerTrackId === track.id;
                const compatDotClass =
                  rel.zone === 'green'
                    ? 'bg-emerald-400'
                    : rel.zone === 'yellow'
                      ? 'bg-amber-400'
                      : 'bg-slate-600';

                return (
                  <div
                    key={track.id}
                    style={traktorTint && tc.info ? { backgroundColor: tc.info.tint } : undefined}
                    className={`p-3 space-y-2 ${isPlayingDeck ? 'ring-1 ring-inset ring-sky-400/50' : ''}`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleSelectTrack(track.id)}
                        aria-label={`Selecionar ${track.title}`}
                        className="min-h-[44px] min-w-[36px] -ml-1 flex items-center justify-center text-slate-400 hover:text-slate-100 cursor-pointer shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-sky-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${compatDotClass}`} />
                          <span className="text-sm font-medium text-slate-100 leading-snug truncate">
                            {track.title}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">{track.artist}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {ek && (
                            <button
                              type="button"
                              onClick={() => onSelectKey(ek)}
                              style={{ backgroundColor: getKeyColor(ek) }}
                              title={formatTrackProvenance(track, hasAudio)}
                              className="px-2 py-0.5 rounded font-mono text-[11px] font-bold text-white cursor-pointer"
                            >
                              {formatKey(ek, notation)}
                            </button>
                          )}
                          <span
                            title={formatTrackProvenance(track, hasAudio)}
                            className="font-mono text-[11px] text-slate-200 tabular-nums px-1.5 py-0.5 rounded bg-[#141923] border border-[#232b3b]"
                          >
                            {track.bpm > 0 ? `${track.bpm.toFixed(1)} BPM` : '— BPM'}
                          </span>
                          {isEnergyOpen ? (
                            <span className="inline-flex items-center gap-0.5 bg-[#0e1118] border border-[#2a3346] rounded p-0.5">
                              {ENERGY_LEVELS.map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() => {
                                    onUpdateTracksEnergy([track.id], lvl);
                                    setEnergyPickerTrackId(null);
                                  }}
                                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold cursor-pointer ${
                                    trackEnergy === lvl
                                      ? 'bg-sky-500 text-slate-950'
                                      : 'text-slate-300 hover:bg-[#1c2333]'
                                  }`}
                                >
                                  E{lvl}
                                </button>
                              ))}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setVibePickerTrackId(null);
                                setEnergyPickerTrackId(track.id);
                              }}
                              title="Clique para ajustar Energia (E1–E5)"
                              className={`px-1.5 py-0.5 rounded border font-mono text-[11px] font-semibold cursor-pointer ${ENERGY_BADGE_CLASSES[trackEnergy]}`}
                            >
                              E{trackEnergy}
                            </button>
                          )}
                          {trackVibes.map((vibe) => (
                            <button
                              key={vibe}
                              type="button"
                              onClick={() => {
                                setEnergyPickerTrackId(null);
                                setVibePickerTrackId(isVibeOpen ? null : track.id);
                              }}
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${VIBE_BADGE_CLASSES[vibe]}`}
                            >
                              {vibe}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setEnergyPickerTrackId(null);
                              setVibePickerTrackId(isVibeOpen ? null : track.id);
                            }}
                            title="Tags de Vibe/Função"
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
                              isVibeOpen
                                ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                                : 'bg-[#141923] border-[#232b3b] text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <Tag className="w-2.5 h-2.5" />
                            {trackVibes.length === 0 ? 'Vibe' : ''}
                          </button>
                          {track.playtime > 0 && (
                            <span className="font-mono text-[11px] text-slate-500">
                              {formatDuration(track.playtime)}
                            </span>
                          )}
                          {setupProfile !== 'cdj' && track.isStem && (
                            <span className="font-mono text-[10px] font-semibold text-cyan-300">STEMS</span>
                          )}
                          {track.cues.length > 0 && (
                            <span className="font-mono text-[10px] text-amber-300/90">
                              {track.cues.length} {setupProfile === 'traktor' ? 'Cues' : 'Hot Cues'}
                            </span>
                          )}
                        </div>
                        {isVibeOpen && (
                          <div className="flex flex-wrap items-center gap-1 mt-1.5 pt-1.5 border-t border-[#1f2533]">
                            {VIBE_TAGS.map((vibe) => {
                              const active = trackVibes.includes(vibe);
                              return (
                                <button
                                  key={vibe}
                                  type="button"
                                  onClick={() => onToggleTracksVibe([track.id], vibe)}
                                  className={`px-2 py-0.5 rounded border text-[10px] font-medium transition cursor-pointer ${
                                    active
                                      ? VIBE_BADGE_CLASSES[vibe]
                                      : 'bg-[#111520] border-[#252d3e] text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {vibe}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5">
                      {hasAudio && audioMap[track.id]?.file && (
                        <button
                          type="button"
                          disabled={isAnalyzing}
                          onClick={() => onAnalyzeTrackAudio(track.id)}
                          aria-label={`Analisar áudio de ${track.title}`}
                          className="min-h-[44px] px-2.5 inline-flex items-center justify-center gap-1 rounded-lg bg-[#131720] border border-[#222938] text-slate-300 hover:text-sky-200 text-xs disabled:opacity-50 cursor-pointer"
                        >
                          {isAnalyzing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                          ) : (
                            <Activity className="w-3.5 h-3.5 text-sky-400" />
                          )}
                          <span>Analisar Áudio</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => (hasAudio ? onOpenDeckForTrack(track.id) : triggerAttachAudio(track.id))}
                        aria-label={hasAudio ? `Ouvir ${track.title}` : `Anexar áudio em ${track.title}`}
                        className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border cursor-pointer ${
                          hasAudio
                            ? 'bg-sky-500/15 border-sky-400/35 text-sky-300'
                            : 'bg-[#131720] border-[#222938] text-slate-300'
                        }`}
                      >
                        {hasAudio ? <Headphones className="w-4 h-4" /> : <FileAudio className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditTrack(track)}
                        aria-label={`Editar ${track.title}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-[#131720] border border-[#222938] text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddTracksToSet([track.id])}
                        aria-label={`Adicionar ${track.title} ao setlist`}
                        className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Set
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Visão Desktop (>= md): Tabela fixa sem estouro horizontal em 1280px */}
            <table className="hidden md:table w-full table-fixed text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#0e1118] border-b border-[#1f2533] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2 pl-3 pr-1 w-8">
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = pageSlice.map((r) => r.track.id);
                        const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedTrackIds.has(id));
                        if (allSelected) onClearSelection();
                        else onSelectVisible(visibleIds);
                      }}
                      aria-label="Selecionar todas as faixas visíveis"
                      className="text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {pageSlice.length > 0 && pageSlice.every((r) => selectedTrackIds.has(r.track.id)) ? (
                        <CheckSquare className="w-3.5 h-3.5 text-sky-400" />
                      ) : (
                        <Square className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </th>
                  <th className="py-2 px-2">Faixa</th>
                  <th className="py-2 px-1.5 w-[78px]">
                    <div>Key</div>
                    <div className="text-[9px] font-normal normal-case tracking-normal text-slate-500">(tom)</div>
                  </th>
                  <th className="py-2 px-1.5 w-[66px] text-right">
                    <div>BPM</div>
                    <div className="text-[9px] font-normal normal-case tracking-normal text-slate-500">(pitch)</div>
                  </th>
                  <th className="py-2 pl-1.5 pr-3 w-[116px] text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1f2c]">
                {pageSlice.map(({ track, acoustic, rel }) => {
                  const isSelected = selectedTrackIds.has(track.id);
                  const tc = resolveTrackTraktorColor(track);
                  const hasAudio = Boolean(audioMap[track.id]);
                  const isAnalyzing = analyzingTrackIds.has(track.id);
                  const isPlayingDeck = activeDeckTrackId === track.id;
                  const ek = acoustic.effectiveKey;
                  const trackEnergy = energyOf(track);
                  const trackVibes = track.vibes || [];
                  const isEnergyOpen = energyPickerTrackId === track.id;
                  const isVibeOpen = vibePickerTrackId === track.id;

                  const compatDotClass =
                    rel.zone === 'green'
                      ? 'bg-emerald-400'
                      : rel.zone === 'yellow'
                        ? 'bg-amber-400'
                        : 'bg-slate-600';

                  return (
                    <tr
                      key={track.id}
                      style={traktorTint && tc.info ? { backgroundColor: tc.info.tint } : undefined}
                      className={`group transition-colors hover:bg-[#171c27] ${isPlayingDeck ? 'ring-1 ring-inset ring-sky-400/50' : ''}`}
                    >
                      <td className="py-2.5 pl-3 pr-1 align-top">
                        <button
                          type="button"
                          onClick={() => onToggleSelectTrack(track.id)}
                          aria-label={`Selecionar ${track.title}`}
                          className="mt-0.5 text-slate-500 hover:text-slate-200 cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-3.5 h-3.5 text-sky-400" />
                          ) : (
                            <Square className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>

                      <td className="py-2.5 px-2 align-top min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${compatDotClass}`}
                            title={rel.label}
                          />
                          <span className="text-[13px] font-medium text-slate-100 leading-snug truncate">
                            {track.title}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
                          <span className="truncate max-w-[150px] xl:max-w-[220px]">{track.artist}</span>
                          <span className="text-slate-600">·</span>
                          {isEnergyOpen ? (
                            <span className="inline-flex items-center gap-0.5 bg-[#0b0d11] border border-[#2a3346] rounded p-0.5">
                              {ENERGY_LEVELS.map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() => {
                                    onUpdateTracksEnergy([track.id], lvl);
                                    setEnergyPickerTrackId(null);
                                  }}
                                  className={`px-1 py-0.5 rounded font-mono text-[10px] font-bold leading-none cursor-pointer ${
                                    trackEnergy === lvl
                                      ? 'bg-sky-500 text-slate-950'
                                      : 'text-slate-300 hover:bg-[#1c2333]'
                                  }`}
                                >
                                  E{lvl}
                                </button>
                              ))}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setVibePickerTrackId(null);
                                setEnergyPickerTrackId(track.id);
                              }}
                              title="Clique para ajustar Energia (E1–E5)"
                              className={`px-1 py-0.5 rounded border font-mono text-[10px] font-semibold leading-none hover:brightness-125 transition cursor-pointer ${ENERGY_BADGE_CLASSES[trackEnergy]}`}
                            >
                              E{trackEnergy}
                            </button>
                          )}
                          {trackVibes.map((vibe) => (
                            <button
                              key={vibe}
                              type="button"
                              onClick={() => {
                                setEnergyPickerTrackId(null);
                                setVibePickerTrackId(isVibeOpen ? null : track.id);
                              }}
                              title="Clique para editar tags de Vibe/Função"
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium leading-none hover:brightness-125 transition cursor-pointer ${VIBE_BADGE_CLASSES[vibe]}`}
                            >
                              {vibe}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setEnergyPickerTrackId(null);
                              setVibePickerTrackId(isVibeOpen ? null : track.id);
                            }}
                            title="Selecionar tags rápidas de Vibe/Função"
                            aria-label={`Tags de vibe de ${track.title}`}
                            className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded border text-[10px] leading-none transition cursor-pointer ${
                              isVibeOpen
                                ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                                : 'bg-transparent border-transparent text-slate-500 opacity-70 group-hover:opacity-100 hover:border-[#2a3346] hover:text-slate-200'
                            }`}
                          >
                            <Tag className="w-2.5 h-2.5" />
                            {trackVibes.length === 0 && <span className="hidden xl:inline">Vibe</span>}
                          </button>
                          {track.playtime > 0 && (
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {formatDuration(track.playtime)}
                            </span>
                          )}
                          {setupProfile !== 'cdj' && track.isStem && (
                            <span
                              className="font-mono text-[10px] font-semibold text-cyan-300"
                              title="Faixa separada em canais (Stems)"
                            >
                              STEMS
                            </span>
                          )}
                          {track.cues.length > 0 && (
                            <span
                              className="font-mono text-[10px] text-amber-300/90"
                              title="Pontos de marcação (Cue Points)"
                            >
                              {track.cues.length} {setupProfile === 'traktor' ? 'Cues' : 'Hot Cues'}
                            </span>
                          )}
                          {track.genre && (
                            <span className="hidden xl:inline text-[11px] text-slate-500 truncate max-w-[110px]">
                              {track.genre}
                            </span>
                          )}
                        </div>
                        {isVibeOpen && (
                          <div className="flex flex-wrap items-center gap-1 mt-1.5">
                            {VIBE_TAGS.map((vibe) => {
                              const active = trackVibes.includes(vibe);
                              return (
                                <button
                                  key={vibe}
                                  type="button"
                                  onClick={() => onToggleTracksVibe([track.id], vibe)}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-medium transition cursor-pointer ${
                                    active
                                      ? VIBE_BADGE_CLASSES[vibe]
                                      : 'bg-[#0e1118] border-[#252d3e] text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {vibe}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {acoustic.acousticWarning && (
                          <div className="text-[11px] text-amber-400/90 mt-1">{acoustic.acousticWarning}</div>
                        )}
                      </td>

                      <td className="py-2.5 px-1.5 align-top whitespace-nowrap">
                        {ek ? (
                          <div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onSelectKey(ek)}
                                style={{ backgroundColor: getKeyColor(ek) }}
                                className="px-1.5 py-0.5 rounded font-mono text-[11px] font-bold text-white cursor-pointer hover:brightness-110 transition"
                                title={`Focar roda harmônica em ${formatKey(ek, notation)} — ${formatTrackProvenance(track, hasAudio)}`}
                              >
                                {formatKey(ek, notation)}
                              </button>
                              {tc.info && (
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: tc.info.hex }}
                                  title={`Cor DJ: ${tc.info.name}`}
                                />
                              )}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500 mt-0.5 truncate">
                              {formatKeySecondary(ek, notation)}
                            </div>
                            {acoustic.keyShifted && track.openKey && (
                              <div className="font-mono text-[10px] text-amber-400">
                                Orig {formatKey(track.openKey, notation)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500 font-mono">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-1.5 align-top text-right whitespace-nowrap">
                        <div
                          title={formatTrackProvenance(track, hasAudio)}
                          className="font-mono text-xs text-slate-200 tabular-nums"
                        >
                          {track.bpm > 0 ? track.bpm.toFixed(1) : '—'}
                        </div>
                        {track.bpm > 0 && (
                          <div
                            className={`font-mono text-[10px] tabular-nums ${
                              acoustic.artifactRisk
                                ? 'text-amber-400'
                                : Math.abs(acoustic.deltaPct) <= 2
                                  ? 'text-emerald-400/80'
                                  : 'text-slate-500'
                            }`}
                          >
                            {acoustic.deltaPct >= 0 ? '+' : ''}
                            {acoustic.deltaPct.toFixed(1)}%
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 pl-1.5 pr-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {hasAudio && audioMap[track.id]?.file && (
                            <button
                              type="button"
                              disabled={isAnalyzing}
                              onClick={() => onAnalyzeTrackAudio(track.id)}
                              title="Analisar Áudio (Energia real E1–E5 + Hot Cues estruturais)"
                              aria-label={`Analisar áudio de ${track.title}`}
                              className="p-1.5 rounded-md bg-[#131720] border border-[#222938] text-slate-400 hover:text-sky-300 hover:border-sky-500/40 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              {isAnalyzing ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                              ) : (
                                <Activity className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => (hasAudio ? onOpenDeckForTrack(track.id) : triggerAttachAudio(track.id))}
                            title={hasAudio ? 'Ouvir no Deck de Prévia com Cue Points' : 'Anexar arquivo de áudio local para ouvir e testar Cues'}
                            aria-label={hasAudio ? `Ouvir ${track.title}` : `Anexar áudio em ${track.title}`}
                            className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                              hasAudio
                                ? 'bg-sky-500/15 border-sky-400/35 text-sky-300 hover:bg-sky-500/25'
                                : 'bg-[#131720] border-[#222938] text-slate-400 hover:text-slate-200 hover:border-[#323c52]'
                            }`}
                          >
                            {hasAudio ? <Headphones className="w-3.5 h-3.5" /> : <FileAudio className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditTrack(track)}
                            title="Editar dados e Cue Points (marcações)"
                            aria-label={`Editar ${track.title}`}
                            className="p-1.5 rounded-md bg-[#131720] border border-[#222938] text-slate-400 hover:text-slate-200 hover:border-[#323c52] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddTracksToSet([track.id])}
                            title="Adicionar ao Setlist"
                            aria-label={`Adicionar ${track.title} ao setlist`}
                            className="p-1.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* Paginação */}
      {enriched.length > PAGE_SIZE && (
        <div className="px-4 py-2 border-t border-[#1f2533] bg-[#0e1118] flex items-center justify-between text-xs text-slate-400">
          <span className="tabular-nums">
            Mostrando {startIdx + 1}–{Math.min(enriched.length, startIdx + PAGE_SIZE)} de {enriched.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#161b24] border border-[#252d3d] disabled:opacity-40 hover:text-slate-100 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Anterior
            </button>
            <button
              type="button"
              disabled={safePage >= maxPage}
              onClick={() => setPage((p) => Math.min(maxPage, p + 1))}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#161b24] border border-[#252d3d] disabled:opacity-40 hover:text-slate-100 cursor-pointer"
            >
              Próxima
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
