import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import type {
  EnergyCurveMode,
  HarmonizeOptions,
  HarmonizeStrategy,
  NotationMode,
  SetlistItem,
  Track,
} from '../types';
import { autoHarmonizeSetlist, formatKey, getKeyColor } from '../lib/harmonicEngine';
import { makeUid } from '../lib/djParsers';

export type HarmonizerSource = 'selection' | 'filtered' | 'setlist';

interface HarmonizerModalProps {
  isOpen: boolean;
  setlist: SetlistItem[];
  selectedTracks?: Track[];
  filteredTracks?: Track[];
  trackMap: Map<string, Track>;
  targetBpm: number;
  keyLock: boolean;
  notation: NotationMode;
  setupProfile?: 'traktor' | 'rekordbox' | 'cdj';
  onClose: () => void;
  onApplyProposal: (items: SetlistItem[], energyCurve: EnergyCurveMode) => void;
}

export const HarmonizerModal: React.FC<HarmonizerModalProps> = ({
  isOpen,
  setlist,
  selectedTracks = [],
  filteredTracks = [],
  trackMap,
  targetBpm,
  keyLock,
  notation,
  setupProfile = 'traktor',
  onClose,
  onApplyProposal,
}) => {
  const [source, setSource] = useState<HarmonizerSource>('filtered');
  const [options, setOptions] = useState<HarmonizeOptions>({
    strategy: 'balanced',
    energyCurve: 'peak',
    lockFirst: false,
    lockLast: false,
    allowTranspose: false,
    spaceArtists: true,
  });

  useEffect(() => {
    if (!isOpen) return;
    if (selectedTracks.length >= 3) setSource('selection');
    else if (filteredTracks.length >= 3) setSource('filtered');
    else setSource('setlist');
  }, [isOpen, selectedTracks.length, filteredTracks.length]);

  const activeItems = useMemo<SetlistItem[]>(() => {
    if (source === 'selection' && selectedTracks.length >= 3) {
      return selectedTracks.map((t) => ({
        uid: makeUid('harm'),
        trackId: t.id,
        transpose: 0,
        tested: false,
        customNote: '',
      }));
    }
    if (source === 'filtered' && filteredTracks.length >= 3) {
      return filteredTracks.map((t) => ({
        uid: makeUid('harm'),
        trackId: t.id,
        transpose: 0,
        tested: false,
        customNote: '',
      }));
    }
    return setlist;
  }, [source, selectedTracks, filteredTracks, setlist]);

  const effectiveOptions = useMemo(
    () => (setupProfile === 'cdj' ? { ...options, allowTranspose: false } : options),
    [options, setupProfile]
  );

  const proposal = useMemo(() => {
    if (!isOpen) return null;
    return autoHarmonizeSetlist(activeItems, trackMap, targetBpm, keyLock, effectiveOptions);
  }, [isOpen, activeItems, trackMap, targetBpm, keyLock, effectiveOptions]);

  if (!isOpen || !proposal) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="studio-surface rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">Auto-Harmonizador</h2>
              <p className="text-xs text-slate-400">
                Harmoniza suas faixas pela Roda Harmônica e Curva de Energia e já envia pronto para a Jornada
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1e2533] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Origem das Faixas */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">Origem:</span>
            <button
              type="button"
              disabled={selectedTracks.length < 3}
              onClick={() => setSource('selection')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
                source === 'selection'
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-[#141923] border-[#242d3f] text-slate-300'
              }`}
            >
              Selecionadas ({selectedTracks.length})
            </button>
            <button
              type="button"
              disabled={filteredTracks.length < 3}
              onClick={() => setSource('filtered')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
                source === 'filtered'
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-[#141923] border-[#242d3f] text-slate-300'
              }`}
            >
              Biblioteca Filtrada ({filteredTracks.length})
            </button>
            <button
              type="button"
              disabled={setlist.length < 3}
              onClick={() => setSource('setlist')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
                source === 'setlist'
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-[#141923] border-[#242d3f] text-slate-300'
              }`}
            >
              Jornada Atual ({setlist.length})
            </button>
          </div>

          {activeItems.length < 3 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Selecione ou carregue pelo menos 3 faixas para usar o Auto-Harmonizador.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Estratégia
                  </label>
                  <select
                    value={options.strategy}
                    onChange={(e) =>
                      setOptions((o) => ({ ...o, strategy: e.target.value as HarmonizeStrategy }))
                    }
                    className="studio-input w-full px-3 py-2 rounded-lg text-xs"
                  >
                    <option value="balanced">Equilibrada (Harmonia + BPM + Energia)</option>
                    <option value="fluency">Máxima Fluidez Harmônica</option>
                    <option value="energy">Priorizar Escada de Energia</option>
                    <option value="bpm">Fluxo Suave de BPM</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Curva de Energia
                  </label>
                  <select
                    value={options.energyCurve}
                    onChange={(e) =>
                      setOptions((o) => ({ ...o, energyCurve: e.target.value as EnergyCurveMode }))
                    }
                    className="studio-input w-full px-3 py-2 rounded-lg text-xs"
                  >
                    <option value="peak">Arco com Pico (~65% clímax + fechamento)</option>
                    <option value="asc">Crescente (Aquecimento → Pico)</option>
                    <option value="desc">Decrescente (After / Relaxamento)</option>
                    <option value="wave">Ondas (Alterna picos e respiros)</option>
                    <option value="plateau">Platô / Mainstage (Sobe rápido e sustenta)</option>
                    <option value="warmup">Warm-up Controlado (Estável E2–E3)</option>
                    <option value="double_peak">Dois Clímax (2 picos + vale central)</option>
                    <option value="keep">Manter energia natural das faixas</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  { key: 'lockFirst', label: 'Travar música de abertura (#1)', disabled: false },
                  { key: 'lockLast', label: 'Travar música de encerramento (última)', disabled: false },
                  { key: 'spaceArtists', label: 'Evitar artistas repetidos em sequência', disabled: false },
                  {
                    key: 'allowTranspose',
                    label:
                      setupProfile === 'cdj'
                        ? 'Key Shift (± st) desativado no perfil CDJ/XDJ'
                        : 'Sugerir Key Shift (±1–2 st) em choques',
                    disabled: setupProfile === 'cdj',
                  },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2 p-2.5 rounded-lg bg-[#0d1016] border border-[#1f2533] ${
                      opt.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={opt.disabled}
                      checked={Boolean(effectiveOptions[opt.key as keyof HarmonizeOptions])}
                      onChange={(e) =>
                        setOptions((o) => ({ ...o, [opt.key]: e.target.checked }))
                      }
                      className="accent-emerald-400"
                    />
                    <span className="text-slate-200">{opt.label}</span>
                  </label>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-[#0d1016] border border-[#1f2533] flex items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] text-slate-500">Set Atual</div>
                  <div className="text-xl font-mono font-bold text-slate-200 tabular-nums">
                    {proposal.before.fluency}%
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {proposal.before.greenCount} suaves · {proposal.before.redCount} choques
                  </div>
                </div>

                <ArrowRight className="w-5 h-5 text-emerald-400 shrink-0" />

                <div className="text-right">
                  <div className="text-[11px] text-emerald-400">Ordem Sugerida</div>
                  <div className="text-xl font-mono font-bold text-emerald-300 tabular-nums">
                    {proposal.after.fluency}%
                  </div>
                  <div className="text-[11px] text-emerald-300/80">
                    {proposal.after.greenCount} suaves · {proposal.after.redCount} choques
                    {proposal.transposeCount > 0 ? ` · ${proposal.transposeCount} ajustes de tom` : ''}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-semibold uppercase tracking-wider">
                    Prévia da sequência ({proposal.items.length} faixas)
                  </span>
                  {proposal.items.length > 5 && <span>Role para ver todas ↓</span>}
                </div>
                <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                {proposal.items.map((it, i) => {
                  const t = trackMap.get(it.trackId);
                  if (!t) return null;
                  return (
                    <div
                      key={it.uid}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#131823] border border-[#1f2636] text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-slate-500 w-5">{i + 1}.</span>
                        <span className="text-slate-100 font-medium truncate">{t.title}</span>
                        <span className="text-slate-500 truncate hidden sm:inline">— {t.artist}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {it.transpose !== 0 && (
                          <span className="font-mono text-[10px] text-amber-300">
                            {it.transpose > 0 ? '+' : ''}
                            {it.transpose}st
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {t.bpm || '—'}
                        </span>
                        {t.openKey && (
                          <span
                            className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold text-white"
                            style={{ backgroundColor: getKeyColor(t.openKey) }}
                          >
                            {formatKey(t.openKey, notation)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#1f2533] bg-[#0e1118] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[#161b24] hover:bg-[#1f2636] border border-[#273044] text-xs font-medium text-slate-300 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={activeItems.length < 3}
            onClick={() => {
              onApplyProposal(proposal.items, effectiveOptions.energyCurve);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {source === 'setlist' ? 'Aplicar na Jornada' : 'Enviar Harmonizado p/ Jornada'}
          </button>
        </div>
      </div>
    </div>
  );
};
