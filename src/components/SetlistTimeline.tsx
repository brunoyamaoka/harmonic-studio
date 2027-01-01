import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CloudUpload,
  Copy,
  GripVertical,
  Headphones,
  Minus,
  Play,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  EnergyCurveMode,
  LocalAudioAttachment,
  NotationMode,
  SetScorecard,
  SetlistItem,
  SetupProfile,
  Track,
} from '../types';
import {
  calculateAcousticState,
  energyOf,
  formatDuration,
  formatKey,
  formatTrackProvenance,
  generateTransitionDiagnostics,
  getKeyColor,
  resolveTrackTraktorColor,
  targetEnergyAt,
} from '../lib/harmonicEngine';

interface SetlistTimelineProps {
  setTitle: string;
  setlist: SetlistItem[];
  trackMap: Map<string, Track>;
  scorecard: SetScorecard;
  targetBpm: number;
  keyLock: boolean;
  notation: NotationMode;
  setupProfile: SetupProfile;
  audioMap: Record<string, LocalAudioAttachment>;
  activeEnergyCurve?: EnergyCurveMode | null;
  onChangeSetTitle: (title: string) => void;
  onReorder: (fromIdx: number, toIdx: number) => void;
  onRemoveItem: (uid: string) => void;
  onClearSetlist: () => void;
  onUpdateTranspose: (uid: string, nextTranspose: number) => void;
  onToggleTested: (uid: string) => void;
  onUpdateNote: (uid: string, note: string) => void;
  onAuditionPair: (keyA: string | null, keyB: string | null) => void;
  onOpenDeck: (trackId: string) => void;
  onExportTraktorNML: () => void;
  onExportRekordboxXML: () => void;
  onExportM3U8: () => void;
  onExportCSV: () => void;
  onCopyDJScript: () => void;
  onSaveSnapshot: () => void;
  onOpenCreatorKit: () => void;
  onOpenVersions: () => void;
  onSuggestNext?: (key: string | null, bpm: number | null) => void;
}

export const SetlistTimeline: React.FC<SetlistTimelineProps> = ({
  setTitle,
  setlist,
  trackMap,
  scorecard,
  targetBpm,
  keyLock,
  notation,
  setupProfile,
  audioMap,
  activeEnergyCurve = null,
  onChangeSetTitle,
  onReorder,
  onRemoveItem,
  onClearSetlist,
  onUpdateTranspose,
  onToggleTested,
  onUpdateNote,
  onAuditionPair,
  onOpenDeck,
  onExportTraktorNML,
  onExportRekordboxXML,
  onExportM3U8,
  onExportCSV,
  onCopyDJScript,
  onSaveSnapshot,
  onOpenCreatorKit,
  onOpenVersions,
  onSuggestNext,
}) => {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropTargetIdx, setDropTargetIdx] = useState<number | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => {
    return setlist
      .map((item) => ({ item, track: trackMap.get(item.trackId) }))
      .filter((x): x is { item: SetlistItem; track: Track } => Boolean(x.track));
  }, [setlist, trackMap]);

  const bpmStats = useMemo(() => {
    const raw = rows.map((r) => (r.track.bpm && r.track.bpm > 0 ? r.track.bpm : targetBpm || 0));
    const valid = raw.filter((b) => b > 0);
    if (valid.length === 0) return { arc: [] as number[], min: 0, max: 0 };
    return {
      arc: raw,
      min: Math.round(Math.min(...valid)),
      max: Math.round(Math.max(...valid)),
    };
  }, [rows, targetBpm]);

  const lastTrackInfo = useMemo(() => {
    if (rows.length === 0) return null;
    const last = rows[rows.length - 1];
    const ac = calculateAcousticState(last.track, targetBpm, keyLock, last.item.transpose || 0);
    return {
      key: ac.effectiveKey,
      bpm: last.track.bpm && last.track.bpm > 0 ? Math.round(last.track.bpm) : null,
      title: last.track.title,
    };
  }, [rows, targetBpm, keyLock]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Desenhar Curva de Energia (E1–E5) + linha de BPM sobreposta
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 320;
    const height = 56;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const arc = scorecard.energyArc;
    if (arc.length === 0) return;

    // Linhas horizontais sutis de grade (E2, E3, E4)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    [14, 28, 42].forEach((y) => {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(width - 8, y);
      ctx.stroke();
    });

    const padX = 12;
    const spanX = Math.max(1, width - padX * 2);
    const yForEnergy = (e: number) => height - 8 - ((Math.max(1, Math.min(5, e)) - 1) / 4) * (height - 18);

    const downsample = (values: number[]) => {
      if (values.length <= 48) return values;
      const bins = 36;
      return Array.from({ length: bins }, (_, b) => {
        const start = Math.floor((b / bins) * values.length);
        const end = Math.max(start + 1, Math.floor(((b + 1) / bins) * values.length));
        let sum = 0;
        for (let i = start; i < end; i++) sum += values[i];
        return sum / (end - start);
      });
    };

    // Linha-guia pontilhada da curva escolhida na harmonização
    if (activeEnergyCurve && activeEnergyCurve !== 'keep' && arc.length > 1) {
      const steps = 40;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const targetE = targetEnergyAt(s, steps + 1, activeEnergyCurve);
        if (targetE === null) continue;
        const x = padX + (s / steps) * spanX;
        const y = yForEnergy(targetE);
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Linha secundária de BPM (âmbar) normalizada no mesmo eixo
    const bpmValid = bpmStats.arc.filter((b) => b > 0);
    if (bpmValid.length > 1) {
      const bpmValues = downsample(bpmStats.arc);
      const minBpm = bpmStats.min;
      const maxBpm = bpmStats.max;
      const range = Math.max(4, maxBpm - minBpm);
      const bpmPts = bpmValues.map((b, i) => {
        const norm = maxBpm === minBpm ? 0.5 : (b - minBpm) / range;
        return {
          x: padX + (i / (bpmValues.length - 1)) * spanX,
          y: height - 10 - norm * (height - 22),
        };
      });
      ctx.save();
      ctx.beginPath();
      bpmPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Para sets muito longos (> 48 faixas), suavizar por janelas para mostrar claramente os picos
    const plotValues = downsample(arc);

    const pts = plotValues.map((e, i) => ({
      x: plotValues.length === 1 ? width / 2 : padX + (i / (plotValues.length - 1)) * spanX,
      y: yForEnergy(e),
    }));

    if (pts.length > 1) {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');

      ctx.beginPath();
      ctx.moveTo(pts[0].x, height - 4);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, height - 4);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Mostrar pontos individuais em sets menores (<= 24 faixas) para evitar poluição visual
    if (arc.length <= 24) {
      pts.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#0e1118';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });
    }
  }, [scorecard.energyArc, activeEnergyCurve, bpmStats]);

  const fluencyColor =
    scorecard.fluency >= 85
      ? 'text-emerald-400'
      : scorecard.fluency >= 65
        ? 'text-amber-400'
        : 'text-rose-400';

  const isPioneer = setupProfile === 'rekordbox' || setupProfile === 'cdj';

  return (
    <section className="studio-surface rounded-xl flex flex-col h-full w-full relative lg:absolute lg:inset-0 overflow-hidden">
      <h2 className="sr-only">Setlist e Linha do Tempo</h2>

      {/* Cabeçalho — Deck de Controle estilo CDJ / Controladora */}
      <div className="px-3.5 py-2.5 border-b border-[#1f2533] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={setTitle}
            onChange={(e) => onChangeSetTitle(e.target.value)}
            aria-label="Nome do Setlist"
            className="bg-transparent text-sm font-display font-semibold text-slate-100 focus:outline-none focus:bg-[#0d1016] focus:px-2 py-0.5 rounded min-w-0 w-full truncate"
            placeholder="Set sem título"
          />
          <span className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-500 shrink-0 select-none">
            DECK
          </span>
        </div>

        {/* Chassis tátil de 2 zonas espaçosas: Controles CDJ (2×2) | Transport Exportar */}
        <div className="p-2 rounded-xl bg-[#0a0d13] border border-[#1d2433] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2 items-stretch">
          {/* Zona 1: Teclas de Controle estilo CDJ em grade 2×2 espaçosa */}
          <div className="grid grid-cols-2 gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onSaveSnapshot}
              disabled={rows.length === 0}
              title="Gravar checkpoint local desta versão do setlist"
              className="h-10 px-2.5 rounded-lg bg-gradient-to-b from-[#161c27] to-[#111620] hover:from-[#1b2230] hover:to-[#151b27] border border-[#242e40] hover:border-sky-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-200 disabled:opacity-40 whitespace-nowrap overflow-hidden transition-all cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.75)] shrink-0" aria-hidden="true" />
              <span className="truncate">Gravar Versão</span>
            </button>

            <button
              type="button"
              onClick={onOpenVersions}
              title="Ver e restaurar versões salvas (local e nuvem)"
              className="h-10 px-2.5 rounded-lg bg-gradient-to-b from-[#161c27] to-[#111620] hover:from-[#1b2230] hover:to-[#151b27] border border-[#242e40] hover:border-cyan-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-200 whitespace-nowrap overflow-hidden transition-all cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.75)] shrink-0" aria-hidden="true" />
              <span className="truncate">Versões Salvas</span>
            </button>

            <button
              type="button"
              onClick={onOpenCreatorKit}
              title="Release Toolkit (YouTube, Instagram, Cola de Cabine e Press Kit)"
              className="h-10 px-2 rounded-lg bg-gradient-to-b from-[#161c27] to-[#111620] hover:from-[#1b2230] hover:to-[#151b27] border border-[#242e40] hover:border-violet-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-200 whitespace-nowrap overflow-hidden transition-all cursor-pointer"
            >
              <Share2 className="w-3 h-3 text-violet-400 shrink-0" />
              <span className="truncate">Release Kit</span>
            </button>

            <button
              type="button"
              onClick={onClearSetlist}
              disabled={rows.length === 0}
              title="Limpar setlist e recomeçar"
              aria-label="Limpar setlist"
              className="h-10 px-2.5 rounded-lg bg-gradient-to-b from-[#161c27] to-[#111620] hover:from-rose-500/15 hover:to-rose-500/10 border border-[#242e40] hover:border-rose-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-rose-200 disabled:opacity-40 whitespace-nowrap overflow-hidden transition-all cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400/80 shadow-[0_0_6px_rgba(251,113,133,0.6)] shrink-0" aria-hidden="true" />
              <span className="truncate">Limpar</span>
            </button>
          </div>

          {/* Zona 2: Transport Bay estilo CDJ-3000 (Anéis metálicos retroiluminados: Nuvem + PC) */}
          <div className="h-[86px] px-2.5 py-1.5 rounded-lg bg-[#0d1119] border border-[#1f2839] shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)] flex flex-col justify-between shrink-0">
            <div className="flex items-center justify-center gap-1.5 pt-0.5">
              <span className="w-2 h-[1px] bg-slate-700" aria-hidden="true" />
              <span className="text-[9px] font-mono font-semibold uppercase tracking-[0.16em] text-slate-400 leading-none whitespace-nowrap">
                Exportar
              </span>
              <span className="w-2 h-[1px] bg-slate-700" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-center gap-2.5 pb-0.5">
              {/* Anel Transport 1: Nuvem (estilo CUE ring) */}
              <button
                type="button"
                onClick={onOpenVersions}
                title="Sincronizar e salvar playlist na Nuvem"
                className="w-[52px] h-[52px] rounded-full p-[3px] bg-gradient-to-b from-[#232c3e] to-[#121722] shadow-[0_3px_8px_rgba(0,0,0,0.6)] hover:shadow-[0_0_14px_rgba(34,211,238,0.28)] transition-all cursor-pointer group shrink-0"
              >
                <span className="w-full h-full rounded-full bg-gradient-to-b from-[#141c28] to-[#0b0f17] border-[1.5px] border-cyan-400/65 group-hover:border-cyan-300 flex flex-col items-center justify-center gap-0.5 shadow-[inset_0_1px_2px_rgba(255,255,255,0.06)] transition-colors">
                  <CloudUpload className="w-3.5 h-3.5 text-cyan-300 group-hover:scale-105 transition-transform" />
                  <span className="text-[8px] font-mono font-semibold uppercase tracking-wider text-slate-200 leading-none">
                    Nuvem
                  </span>
                </span>
              </button>

              {/* Anel Transport 2: PC (estilo PLAY/EJECT ring) */}
              <div className="relative shrink-0" ref={exportMenuRef}>
                <button
                  type="button"
                  onClick={() => setExportOpen((o) => !o)}
                  disabled={rows.length === 0}
                  title="Exportar playlist para o PC (.xml, .nml, .m3u8, .csv)"
                  aria-label="Exportar playlist para o PC"
                  className="w-[52px] h-[52px] rounded-full p-[3px] bg-gradient-to-b from-[#232c3e] to-[#121722] shadow-[0_3px_8px_rgba(0,0,0,0.6)] hover:shadow-[0_0_14px_rgba(56,189,248,0.32)] disabled:opacity-40 transition-all cursor-pointer group shrink-0"
                >
                  <span className="w-full h-full rounded-full bg-gradient-to-b from-[#141f2f] to-[#0b1019] border-[1.5px] border-sky-400/75 group-hover:border-sky-300 flex flex-col items-center justify-center gap-0.5 shadow-[inset_0_1px_2px_rgba(255,255,255,0.08)] transition-colors">
                    <Upload className="w-3.5 h-3.5 text-sky-300 group-hover:-translate-y-0.5 transition-transform" />
                    <span className="text-[8.5px] font-mono font-bold uppercase tracking-widest text-slate-100 leading-none">
                      PC
                    </span>
                  </span>
                </button>

                {exportOpen && (
                  <div className="absolute right-0 mt-1.5 w-72 rounded-xl studio-elevated shadow-xl py-1.5 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onExportRekordboxXML();
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-[#202736] flex flex-col cursor-pointer ${
                        isPioneer ? 'bg-sky-500/10' : ''
                      }`}
                    >
                      <span className="font-semibold text-slate-100 flex items-center justify-between gap-2">
                        <span>rekordbox / Pioneer CDJ (.xml)</span>
                        {isPioneer && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                            Recomendado
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        DJ_PLAYLISTS + Hot Cues A–H + Loops + Camelot + Guia USB
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onExportTraktorNML();
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-[#202736] flex flex-col cursor-pointer ${
                        setupProfile === 'traktor' ? 'bg-sky-500/10' : ''
                      }`}
                    >
                      <span className="font-semibold text-slate-100 flex items-center justify-between gap-2">
                        <span>Traktor Pro 4 (.nml)</span>
                        {setupProfile === 'traktor' && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                            Recomendado
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-slate-400">Playlist + Cores automáticas + campo COMMENT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onExportM3U8();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-[#202736] flex flex-col cursor-pointer"
                    >
                      <span className="font-medium text-slate-200">Playlist Universal (.m3u8)</span>
                      <span className="text-[11px] text-slate-400">Funciona no Serato, VirtualDJ e Engine DJ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onExportCSV();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-[#202736] flex flex-col cursor-pointer"
                    >
                      <span className="font-medium text-slate-200">Planilha de Análise (.csv)</span>
                      <span className="text-[11px] text-slate-400">Reimportável + diagnóstico de transições</span>
                    </button>
                    <div className="my-1 border-t border-[#252d3e]" />
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onCopyDJScript();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-[#202736] flex items-center gap-2 text-sky-300 font-medium cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copiar Roteiro de Transições
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Placar & Curva de Energia */}
      <div className="px-4 py-3 border-b border-[#1f2533] bg-[#0e1118]/70 space-y-2.5">
        <div className="grid grid-cols-4 gap-1.5 text-center">
          <div className="px-1.5 py-2 rounded-lg bg-[#121620] border border-[#1f2636] min-w-0 overflow-hidden">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 truncate">Fluidez</div>
            <div className={`text-sm xl:text-base font-mono font-bold tabular-nums truncate ${fluencyColor}`}>
              {scorecard.fluency}%
            </div>
          </div>
          <div className="px-1.5 py-2 rounded-lg bg-[#121620] border border-[#1f2636] min-w-0 overflow-hidden">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 truncate">Faixas</div>
            <div className="text-sm xl:text-base font-mono font-bold text-slate-100 tabular-nums truncate">
              {scorecard.totalTracks}
            </div>
          </div>
          <div
            className="px-1.5 py-2 rounded-lg bg-[#121620] border border-[#1f2636] min-w-0 overflow-hidden"
            title={formatDuration(scorecard.totalDurationSec)}
          >
            <div className="text-[10px] uppercase tracking-wider text-slate-500 truncate">Duração</div>
            <div className="text-sm xl:text-base font-mono font-bold text-slate-100 tabular-nums truncate">
              {scorecard.totalDurationSec >= 3600
                ? `${Math.floor(scorecard.totalDurationSec / 3600)}h ${String(
                    Math.floor((scorecard.totalDurationSec % 3600) / 60)
                  ).padStart(2, '0')}m`
                : formatDuration(scorecard.totalDurationSec)}
            </div>
          </div>
          <div className="px-1.5 py-2 rounded-lg bg-[#121620] border border-[#1f2636] min-w-0 overflow-hidden">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 truncate">BPM Médio</div>
            <div className="text-sm xl:text-base font-mono font-bold text-slate-100 tabular-nums truncate">
              {scorecard.avgBpm || '—'}
            </div>
          </div>
        </div>

        {rows.length > 0 && (
          <div className="rounded-lg bg-[#10141d] border border-[#1d2433] px-2 pt-1.5 pb-1">
            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 px-1 mb-0.5 flex-wrap">
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <span className="w-2 h-0.5 rounded-full bg-sky-400 inline-block" />
                  Energia (E1–E5)
                </span>
                {bpmStats.max > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-300/90 font-mono tabular-nums">
                    <span className="w-2 h-0.5 rounded-full bg-amber-400 inline-block" />
                    {bpmStats.min === bpmStats.max
                      ? `${bpmStats.min} BPM`
                      : `${bpmStats.min}–${bpmStats.max} BPM`}
                  </span>
                )}
              </span>
              <span className="font-mono tabular-nums">
                <span className="text-emerald-400">{scorecard.greenCount} suaves</span>
                {' · '}
                <span className="text-amber-400">{scorecard.yellowCount} energia</span>
                {' · '}
                <span className="text-rose-400">{scorecard.redCount} choques</span>
              </span>
            </div>
            <canvas ref={canvasRef} className="w-full h-14 block" />
          </div>
        )}
      </div>

      {/* Linha do Tempo Arrastável */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-1.5">
        {rows.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12 text-slate-500">
            <p className="text-sm font-medium text-slate-300">Seu setlist está vazio</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              Clique em + nas faixas da Biblioteca ou use "Ler Print (IA)" para montar sua sequência harmônica.
            </p>
          </div>
        ) : (
          rows.map(({ item, track }, idx) => {
            const ac = calculateAcousticState(track, targetBpm, keyLock, item.transpose || 0);
            const nextRow = rows[idx + 1];
            const diag = nextRow
              ? generateTransitionDiagnostics(
                  item,
                  nextRow.item,
                  track,
                  nextRow.track,
                  targetBpm,
                  keyLock,
                  setupProfile
                )
              : null;
            const tc = resolveTrackTraktorColor(track);
            const hasAudio = Boolean(audioMap[track.id]);

            return (
              <div key={item.uid}>
                {/* Card da Faixa */}
                <div
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null && dragIdx !== idx) setDropTargetIdx(idx);
                  }}
                  onDragLeave={() => setDropTargetIdx(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null && dragIdx !== idx) onReorder(dragIdx, idx);
                    setDragIdx(null);
                    setDropTargetIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragIdx(null);
                    setDropTargetIdx(null);
                  }}
                  className={`rounded-lg bg-[#141923] border transition-all p-2.5 ${
                    dropTargetIdx === idx
                      ? 'border-sky-400 bg-sky-500/10'
                      : item.tested
                        ? 'border-emerald-500/35'
                        : 'border-[#232b3b] hover:border-[#313c52]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div
                      className="flex flex-col items-center gap-1 pt-0.5 text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
                      title="Arraste para reordenar"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                      <span className="font-mono text-[10px] font-bold text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {tc.info && (
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: tc.info.hex }}
                              />
                            )}
                            <span className="text-[13px] font-semibold text-slate-100 truncate">
                              {track.title}
                            </span>
                          </div>
                          <div
                            title={formatTrackProvenance(track, hasAudio)}
                            className="text-[11px] text-slate-400 truncate mt-0.5"
                          >
                            {track.artist} · <span className="font-mono">{track.bpm || '—'} BPM</span> ·{' '}
                            <span className="font-mono">E{energyOf(track)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {ac.effectiveKey && (
                            <span
                              className="px-1.5 py-0.5 rounded font-mono text-[11px] font-bold text-white"
                              style={{ backgroundColor: getKeyColor(ac.effectiveKey) }}
                              title={formatTrackProvenance(track, hasAudio)}
                            >
                              {formatKey(ac.effectiveKey, notation)}
                            </span>
                          )}
                          {hasAudio && (
                            <button
                              type="button"
                              onClick={() => onOpenDeck(track.id)}
                              title="Abrir no Deck de Prévia com Cue Points"
                              className="p-1 rounded bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                            >
                              <Headphones className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.uid)}
                            title="Remover do setlist"
                            aria-label={`Remover ${track.title}`}
                            className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Controle de Key Adjust / Transpose (adaptado ao CDJ) e status Testada */}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        {setupProfile === 'cdj' ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#0d1016] border border-[#222938] text-slate-400">
                              Master Tempo (CDJ)
                            </span>
                            {item.transpose !== 0 && (
                              <button
                                type="button"
                                onClick={() => onUpdateTranspose(item.uid, 0)}
                                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 cursor-pointer"
                                title="CDJ/XDJ standalone não aplica transposição arbitrária — clique para voltar a 0 st"
                              >
                                {item.transpose > 0 ? '+' : ''}
                                {item.transpose}st · Zerar
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <div
                              className="inline-flex items-center gap-1 bg-[#0d1016] border border-[#222938] rounded-md px-1 py-0.5"
                              title="Key Adjust / Transpose (ajuste de tom em semitons)"
                            >
                              <button
                                type="button"
                                onClick={() => onUpdateTranspose(item.uid, Math.max(-12, (item.transpose || 0) - 1))}
                                aria-label="Descer 1 semitom"
                                className="p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-mono text-[11px] px-1 text-slate-300 tabular-nums min-w-[38px] text-center">
                                {item.transpose === 0 ? '0 st' : `${item.transpose > 0 ? '+' : ''}${item.transpose} st`}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateTranspose(item.uid, Math.min(12, (item.transpose || 0) + 1))}
                                aria-label="Subir 1 semitom"
                                className="p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <span className="text-[10px] text-slate-500 hidden xl:inline">Key Shift</span>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleTested(item.uid)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                            item.tested
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                              : 'bg-[#0d1016] border-[#222938] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          {item.tested ? 'Testada' : 'Marcar testada'}
                        </button>
                      </div>

                      {/* Cue Points importados da faixa (antes da anotação) */}
                      {track.cues.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {track.cues.slice(0, 4).map((cue, ci) => {
                            const sec = Math.max(0, Math.round(cue.startMs / 1000));
                            const label = cue.hotcue
                              ? `HC ${setupProfile === 'traktor' ? cue.hotcue : String.fromCharCode(64 + cue.hotcue)}`
                              : cue.typeLabel;
                            return (
                              <span
                                key={`${track.id}-cue-${ci}`}
                                title={`${label} em ${formatDuration(sec)}${cue.name ? ` — ${cue.name}` : ''}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-400/25 text-[10px] font-mono text-sky-200"
                              >
                                <span className="font-semibold text-sky-300">{label}</span>
                                <span className="text-slate-300">{formatDuration(sec)}</span>
                                {cue.name && cue.name !== 'Cue' && (
                                  <span className="text-slate-400 truncate max-w-[90px]">{cue.name}</span>
                                )}
                              </span>
                            );
                          })}
                          {track.cues.length > 4 && (
                            <span className="text-[10px] font-mono text-slate-500">
                              +{track.cues.length - 4} cues
                            </span>
                          )}
                        </div>
                      )}

                      {/* Nota Pessoal do DJ */}
                      <input
                        type="text"
                        value={item.customNote}
                        onChange={(e) => onUpdateNote(item.uid, e.target.value)}
                        placeholder="Anotação de mixagem (ex: entrar no compasso 32, cortar grave)..."
                        className="mt-2 w-full bg-[#0d1016] border border-[#1f2533] focus:border-sky-400/60 focus:outline-none rounded px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Conector de Diagnóstico de Transição */}
                {diag && nextRow && (
                  <div className="my-1.5 mx-2 px-3 py-2 rounded-lg bg-[#0d1016] border border-[#1e2534] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            diag.rel.zone === 'green'
                              ? 'bg-emerald-400'
                              : diag.rel.zone === 'yellow'
                                ? 'bg-amber-400'
                                : 'bg-rose-500'
                          }`}
                        />
                        <span
                          className={`text-[11px] font-semibold truncate ${
                            diag.rel.zone === 'green'
                              ? 'text-emerald-300'
                              : diag.rel.zone === 'yellow'
                                ? 'text-amber-300'
                                : 'text-rose-300'
                          }`}
                        >
                          {diag.rel.label}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {formatKey(diag.acA.effectiveKey, notation)} → {formatKey(diag.acB.effectiveKey, notation)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAuditionPair(diag.acA.effectiveKey, diag.acB.effectiveKey)}
                          title="Ouvir acordes A (esquerda) + B (direita) juntos"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#161c27] hover:bg-[#1f2737] border border-[#283145] text-[10px] font-medium text-sky-300 whitespace-nowrap cursor-pointer"
                        >
                          <Play className="w-2.5 h-2.5 fill-current" />
                          Ouvir A+B
                        </button>
                        {diag.fix && (
                          <button
                            type="button"
                            onClick={() => onUpdateTranspose(nextRow.item.uid, diag.fix!.st)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[10px] font-semibold text-emerald-300 whitespace-nowrap cursor-pointer"
                          >
                            <Wand2 className="w-2.5 h-2.5" />
                            Corrigir ({diag.fix.st > 0 ? '+' : ''}
                            {diag.fix.st}st → {formatKey(diag.fix.newKey, notation)})
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-snug">{diag.phaseAdvice}</p>

                    {diag.stemCueTip && (
                      <p className="text-[11px] text-cyan-300/90 leading-snug">{diag.stemCueTip}</p>
                    )}

                    {(diag.bpmJumpWarn || diag.vocalClash) && (
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-amber-400 pt-0.5">
                        {diag.bpmJumpWarn && (
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Salto de {diag.bpmDiff.toFixed(1)} BPM
                          </span>
                        )}
                        {diag.vocalClash && (
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Possível choque de vocais
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {onSuggestNext && lastTrackInfo && (
          <div className="pt-2 pb-1">
            <button
              type="button"
              onClick={() => onSuggestNext(lastTrackInfo.key, lastTrackInfo.bpm)}
              className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-dashed border-sky-400/40 text-sky-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="truncate">
                Sugerir próxima faixa
                {(lastTrackInfo.key || lastTrackInfo.bpm) && (
                  <span className="text-sky-300/75 font-mono font-normal ml-1.5">
                    (
                    {[
                      lastTrackInfo.key ? formatKey(lastTrackInfo.key, notation) : null,
                      lastTrackInfo.bpm ? `${lastTrackInfo.bpm} BPM` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    )
                  </span>
                )}
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
