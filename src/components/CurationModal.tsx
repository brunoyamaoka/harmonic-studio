import React, { useMemo, useState } from 'react';
import { FolderPlus, SlidersHorizontal, X } from 'lucide-react';
import type { CurationOptions, CurationOrderMode, NotationMode, SetlistItem, Track } from '../types';
import { curateTracksAntiRepetition, formatDuration, formatKey } from '../lib/harmonicEngine';
import { makeUid } from '../lib/djParsers';

interface CurationModalProps {
  isOpen: boolean;
  initialSource: CurationOptions['source'];
  setlistTracks: Track[];
  playlistTracks: Track[];
  selectedTracks: Track[];
  filteredTracks: Track[];
  trackMap: Map<string, Track>;
  targetBpm: number;
  keyLock: boolean;
  notation: NotationMode;
  onClose: () => void;
  onApplyToSet: (items: SetlistItem[]) => void;
  onSaveAsPlaylist: (name: string, trackIds: string[]) => void;
}

export const CurationModal: React.FC<CurationModalProps> = ({
  isOpen,
  initialSource,
  setlistTracks,
  playlistTracks,
  selectedTracks,
  filteredTracks,
  trackMap,
  targetBpm,
  keyLock,
  notation,
  onClose,
  onApplyToSet,
  onSaveAsPlaylist,
}) => {
  const [options, setOptions] = useState<CurationOptions>({
    source: initialSource,
    limitMode: 'count',
    targetValue: 12,
    maxPerArtist: 2,
    maxPerKey: 3,
    lockFirst: true,
    orderMode: 'greedy',
  });

  const sourcePool = useMemo(() => {
    if (options.source === 'selection' && selectedTracks.length > 0) return selectedTracks;
    if (options.source === 'setlist' && setlistTracks.length > 0) return setlistTracks;
    if (options.source === 'playlist' && playlistTracks.length > 0) return playlistTracks;
    return filteredTracks;
  }, [options.source, selectedTracks, setlistTracks, playlistTracks, filteredTracks]);

  const result = useMemo(() => {
    if (!isOpen) return null;
    return curateTracksAntiRepetition(
      sourcePool,
      trackMap,
      targetBpm,
      keyLock,
      options,
      () => makeUid('cur')
    );
  }, [isOpen, sourcePool, trackMap, targetBpm, keyLock, options]);

  if (!isOpen || !result) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="studio-surface rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Curadoria Anti-Repetição
              </h2>
              <p className="text-xs text-slate-400">
                Enxugue uma pasta ou set por quantidade de músicas ou tempo total, limitando artistas e tons repetidos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1e2533] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Origem das Faixas</label>
              <select
                value={options.source}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, source: e.target.value as CurationOptions['source'] }))
                }
                className="studio-input w-full px-2.5 py-2 rounded-lg text-xs"
              >
                <option value="filtered">Biblioteca Filtrada ({filteredTracks.length})</option>
                <option value="setlist">Setlist Atual ({setlistTracks.length})</option>
                <option value="playlist">Pasta Ativa ({playlistTracks.length})</option>
                <option value="selection">Faixas Selecionadas ({selectedTracks.length})</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Meta do Set</label>
              <div className="flex gap-1.5">
                <select
                  value={options.limitMode}
                  onChange={(e) =>
                    setOptions((o) => ({
                      ...o,
                      limitMode: e.target.value as 'count' | 'minutes',
                      targetValue: e.target.value === 'minutes' ? 60 : 12,
                    }))
                  }
                  className="studio-input px-2 py-2 rounded-lg text-xs"
                >
                  <option value="count">Faixas</option>
                  <option value="minutes">Minutos</option>
                </select>
                <input
                  type="number"
                  min={2}
                  max={240}
                  value={options.targetValue}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, targetValue: Math.max(2, Number(e.target.value) || 10) }))
                  }
                  className="studio-input w-20 px-2 py-2 rounded-lg text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Ordenação</label>
              <select
                value={options.orderMode}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, orderMode: e.target.value as CurationOrderMode }))
                }
                className="studio-input w-full px-2.5 py-2 rounded-lg text-xs"
              >
                <option value="greedy">Encaixe Harmônico</option>
                <option value="reharmonize">Cortar + Auto-Harmonizar</option>
                <option value="original">Manter Ordem Original</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Máx. por Artista (0 = livre)</label>
              <input
                type="number"
                min={0}
                max={20}
                value={options.maxPerArtist}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, maxPerArtist: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="studio-input w-full px-2.5 py-2 rounded-lg text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Máx. por Key / Tom (0 = livre)</label>
              <input
                type="number"
                min={0}
                max={20}
                value={options.maxPerKey}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, maxPerKey: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="studio-input w-full px-2.5 py-2 rounded-lg text-xs font-mono"
              />
            </div>

            <label className="flex items-center gap-2 pt-5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={options.lockFirst}
                onChange={(e) => setOptions((o) => ({ ...o, lockFirst: e.target.checked }))}
                className="accent-amber-400"
              />
              Manter a primeira faixa
            </label>
          </div>

          <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-100">
              Mantidas {result.keptItems.length} de {result.totalOriginal} faixas ·{' '}
              <span className="font-mono text-sky-300">{formatDuration(result.durationSec)}</span>
            </span>
            <span className="font-mono text-emerald-400">Fluidez: {result.fluency}%</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#0d1016] border border-[#1f2533] p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 mb-2">
                Mantidas ({result.keptItems.length})
              </div>
              <div className="space-y-1 max-h-52 overflow-y-auto pr-1 text-xs">
                {result.keptItems.map((it, idx) => {
                  const t = trackMap.get(it.trackId);
                  if (!t) return null;
                  return (
                    <div key={it.uid} className="flex items-center justify-between gap-2 py-1 border-b border-[#191f2d]">
                      <span className="truncate text-slate-200">
                        {idx + 1}. {t.title} <span className="text-slate-500">· {t.artist}</span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {formatKey(t.openKey, notation)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl bg-[#0d1016] border border-[#1f2533] p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-400 mb-2">
                Cortadas ({result.cuts.length})
              </div>
              <div className="space-y-1 max-h-52 overflow-y-auto pr-1 text-xs">
                {result.cuts.length === 0 ? (
                  <p className="text-slate-500 py-4 text-center">Nenhuma faixa foi cortada.</p>
                ) : (
                  result.cuts.map((c) => (
                    <div key={c.track.id} className="py-1 border-b border-[#191f2d]">
                      <div className="truncate text-slate-300">{c.track.title}</div>
                      <div className="text-[10px] text-rose-300/80">{c.reason}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#1f2533] bg-[#0e1118] flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[#161b24] hover:bg-[#1f2636] border border-[#273044] text-xs font-medium text-slate-300 cursor-pointer"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={result.keptItems.length === 0}
            onClick={() => {
              onSaveAsPlaylist(
                result.label,
                result.keptItems.map((i) => i.trackId)
              );
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#18202e] hover:bg-[#222c3f] border border-[#2f3c55] text-xs font-semibold text-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Salvar como Pasta
          </button>
          <button
            type="button"
            disabled={result.keptItems.length === 0}
            onClick={() => {
              onApplyToSet(result.keptItems);
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            Carregar no Setlist
          </button>
        </div>
      </div>
    </div>
  );
};
