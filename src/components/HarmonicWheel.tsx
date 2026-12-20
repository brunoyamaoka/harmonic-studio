import React, { useMemo } from 'react';
import { Lock, Music2, Palette, Play, Route, Unlock } from 'lucide-react';
import type { NotationMode, SetlistItem, Track } from '../types';
import {
  OPEN_KEY_DATA,
  POSITION_COLORS,
  calculateAcousticState,
  formatKey,
  getCompatibilityMap,
  getKeyColor,
} from '../lib/harmonicEngine';

interface HarmonicWheelProps {
  selectedKey: string;
  notation: NotationMode;
  targetBpm: number;
  keyLock: boolean;
  traktorTint: boolean;
  showJourney: boolean;
  setlist: SetlistItem[];
  trackMap: Map<string, Track>;
  onSelectKey: (openKey: string) => void;
  onChangeTargetBpm: (bpm: number) => void;
  onSyncSetBpm: () => void;
  onToggleKeyLock: () => void;
  onToggleTraktorTint: () => void;
  onToggleJourney: () => void;
  onAuditionKey: (openKey: string) => void;
  onChangeNotation: (n: NotationMode) => void;
}

const NOTATIONS: Array<{ value: NotationMode; short: string; hint: string }> = [
  { value: 'openkey', short: 'Open Key', hint: 'Traktor (1m, 1d)' },
  { value: 'camelot', short: 'Camelot', hint: 'rekordbox / Pioneer / Serato (8A, 8B)' },
  { value: 'musical', short: 'Musical', hint: 'Notas clássicas (Am, C)' },
];

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function wedgePath(cx: number, cy: number, rIn: number, rOut: number, a0: number, a1: number) {
  const p1 = polar(cx, cy, rOut, a0);
  const p2 = polar(cx, cy, rOut, a1);
  const p3 = polar(cx, cy, rIn, a1);
  const p4 = polar(cx, cy, rIn, a0);
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${rOut} ${rOut} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} A ${rIn} ${rIn} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`;
}

export const HarmonicWheel: React.FC<HarmonicWheelProps> = ({
  selectedKey,
  notation,
  targetBpm,
  keyLock,
  traktorTint,
  showJourney,
  setlist,
  trackMap,
  onSelectKey,
  onChangeTargetBpm,
  onSyncSetBpm,
  onToggleKeyLock,
  onToggleTraktorTint,
  onToggleJourney,
  onAuditionKey,
  onChangeNotation,
}) => {
  const cx = 160;
  const cy = 160;
  const rC = 44;
  const rM = 97;
  const rO = 150;

  const compat = useMemo(() => getCompatibilityMap(selectedKey), [selectedKey]);
  const selectedInfo = OPEN_KEY_DATA[selectedKey] || OPEN_KEY_DATA['1m'];

  const journeyPoints = useMemo(() => {
    if (!showJourney || setlist.length < 2) return [];
    const pts: Array<{ x: number; y: number; step: number }> = [];
    setlist.forEach((item, idx) => {
      const t = trackMap.get(item.trackId);
      if (!t) return;
      const ac = calculateAcousticState(t, targetBpm, keyLock, item.transpose || 0);
      const k = ac.effectiveKey;
      if (!k || !OPEN_KEY_DATA[k]) return;
      const inf = OPEN_KEY_DATA[k];
      const r = inf.mode === 'd' ? (rM + rO) / 2 : (rC + rM) / 2;
      const p = polar(cx, cy, r, (inf.pos - 1) * 30);
      pts.push({ x: p.x, y: p.y, step: idx + 1 });
    });
    return pts;
  }, [showJourney, setlist, trackMap, targetBpm, keyLock]);

  const sectors = useMemo(() => {
    const out: Array<{
      code: string;
      label: string;
      path: string;
      lx: number;
      ly: number;
      fill: string;
      opacity: number;
      stroke: string;
      strokeWidth: number;
      fontSize: number;
    }> = [];

    for (let pos = 1; pos <= 12; pos++) {
      const a0 = (pos - 1) * 30 - 15;
      const a1 = a0 + 30;
      const mid = a0 + 15;
      const fill = POSITION_COLORS[pos];

      (['d', 'm'] as const).forEach((mode) => {
        const code = `${pos}${mode}`;
        const rIn = mode === 'd' ? rM : rC;
        const rOut = mode === 'd' ? rO : rM;
        const lp = polar(cx, cy, (rIn + rOut) / 2, mid);
        const isSel = code === selectedKey;
        const isGreen = compat.green.includes(code);
        const isYellow = compat.yellow.includes(code);

        let opacity = 0.26;
        let stroke = '#11141b';
        let strokeWidth = 1.6;
        if (isSel) {
          opacity = 1;
          stroke = '#ffffff';
          strokeWidth = 3;
        } else if (isGreen) {
          opacity = 0.92;
          stroke = '#10b981';
          strokeWidth = 2.1;
        } else if (isYellow) {
          opacity = 0.72;
          stroke = '#f59e0b';
          strokeWidth = 1.6;
        }

        out.push({
          code,
          label: formatKey(code, notation),
          path: wedgePath(cx, cy, rIn, rOut, a0, a1),
          lx: lp.x,
          ly: lp.y,
          fill,
          opacity,
          stroke,
          strokeWidth,
          fontSize: notation === 'musical' ? (mode === 'd' ? 11.5 : 10.5) : mode === 'd' ? 13 : 11.5,
        });
      });
    }
    return out;
  }, [selectedKey, compat, notation]);

  return (
    <aside className="studio-surface rounded-xl flex flex-col overflow-hidden lg:min-h-[max(840px,calc(100vh-5.5rem))]">
      <div className="px-4 py-3 border-b border-[#1f2533] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Roda Harmônica
            </h2>
            <p className="text-[11px] text-slate-500">Externo: Maior · Interno: Menor</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAuditionKey(selectedKey)}
              title="Ouvir acorde deste tom"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-300 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              {formatKey(selectedKey, notation)}
            </button>
            <button
              type="button"
              onClick={onToggleJourney}
              title="Mostrar trajeto do setlist sobre a roda"
              aria-label="Mostrar trajeto do setlist sobre a roda"
              className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                showJourney
                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300'
                  : 'bg-[#161b24] border-[#252d3d] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Route className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Seletor de Notação da Roda (Open Key / Camelot / Musical) */}
        <div
          className="grid grid-cols-3 bg-[#0b0d11] border border-[#232938] rounded-lg p-0.5 gap-0.5"
          role="group"
          aria-label="Notação de tonalidade da roda"
        >
          {NOTATIONS.map((n) => (
            <button
              key={n.value}
              type="button"
              title={n.hint}
              aria-pressed={notation === n.value}
              onClick={() => onChangeNotation(n.value)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                notation === n.value
                  ? 'bg-[#1f2636] text-slate-100 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {n.short}
            </button>
          ))}
        </div>
      </div>

      {/* Roda SVG Interativa */}
      <div className="px-3 pt-3 pb-2 flex justify-center">
        <svg
          viewBox="0 0 320 320"
          className="w-full max-w-[292px] h-auto select-none"
          role="img"
          aria-label={`Roda harmônica focada em ${formatKey(selectedKey, notation)}`}
        >
          {sectors.map((s) => (
            <g
              key={s.code}
              onClick={() => onSelectKey(s.code)}
              style={{ opacity: s.opacity }}
              className="cursor-pointer transition-opacity duration-150 hover:opacity-100"
            >
              <path d={s.path} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} />
              <text
                x={s.lx}
                y={s.ly}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#ffffff"
                fontSize={s.fontSize}
                fontWeight={700}
                className="font-mono pointer-events-none"
              >
                {s.label}
              </text>
            </g>
          ))}

          {/* Leitura Central */}
          <circle cx={cx} cy={cy} r={rC - 2} fill="#0e1118" stroke="#283042" strokeWidth={2} />
          <text
            x={cx}
            y={cy - 6}
            textAnchor="middle"
            fill="#f8fafc"
            fontSize={14}
            fontWeight={800}
            className="font-mono"
          >
            {formatKey(selectedKey, notation)}
          </text>
          <text
            x={cx}
            y={cy + 11}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize={10}
            className="font-mono"
          >
            {notation === 'musical' ? selectedInfo.code : selectedInfo.short}
          </text>

          {/* Trajeto do Setlist */}
          {journeyPoints.length > 1 && (
            <g className="pointer-events-none">
              <polyline
                points={journeyPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={2}
                strokeDasharray="4 3"
                opacity={0.9}
              />
              {journeyPoints.map((p) => (
                <g key={p.step}>
                  <circle cx={p.x} cy={p.y} r={8.5} fill="#0e1118" stroke="#38bdf8" strokeWidth={1.6} />
                  <text
                    x={p.x}
                    y={p.y + 3}
                    textAnchor="middle"
                    fill="#38bdf8"
                    fontSize={8}
                    fontWeight={800}
                    className="font-mono"
                  >
                    {p.step}
                  </text>
                </g>
              ))}
            </g>
          )}
        </svg>
      </div>

      {/* Referência Rápida do Tom Selecionado */}
      <div className="mx-3 mb-3 p-3 rounded-lg bg-[#0d1016] border border-[#1f2533] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-md flex items-center justify-center font-mono font-bold text-xs text-white shrink-0"
              style={{ backgroundColor: getKeyColor(selectedKey) }}
            >
              {formatKey(selectedKey, notation)}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-100 truncate">
                {selectedInfo.nameEn} ({selectedInfo.short})
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Open Key {selectedInfo.code} · Camelot {selectedInfo.camelot}
              </div>
            </div>
          </div>
          <Music2 className="w-4 h-4 text-slate-600 shrink-0" />
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <div className="px-2 py-1.5 rounded bg-[#131720] border border-[#1e2432]">
            <div className="text-emerald-400 font-medium">Vizinhos (±1)</div>
            <div className="font-mono text-slate-200 mt-0.5">
              {formatKey(compat.prevFourth, notation)} · {formatKey(compat.nextFifth, notation)}
            </div>
          </div>
          <div className="px-2 py-1.5 rounded bg-[#131720] border border-[#1e2432]">
            <div className="text-emerald-400 font-medium">Relativa</div>
            <div className="font-mono text-slate-200 mt-0.5">
              {formatKey(compat.relative, notation)} ({OPEN_KEY_DATA[compat.relative].short})
            </div>
          </div>
          <div className="px-2 py-1.5 rounded bg-[#131720] border border-[#1e2432]">
            <div className="text-amber-400 font-medium">Energy Boost (+2)</div>
            <div className="text-[10px] text-slate-500">(salto de energia)</div>
            <div className="font-mono text-slate-200 mt-0.5">
              {formatKey(compat.energyBoost, notation)} ({OPEN_KEY_DATA[compat.energyBoost].short})
            </div>
          </div>
          <div className="px-2 py-1.5 rounded bg-[#131720] border border-[#1e2432]">
            <div className="text-amber-400 font-medium">Semitom (+1 st)</div>
            <div className="text-[10px] text-slate-500">(subida dramática)</div>
            <div className="font-mono text-slate-200 mt-0.5">
              {formatKey(compat.plusOneSemitone, notation)} ({OPEN_KEY_DATA[compat.plusOneSemitone].short})
            </div>
          </div>
        </div>
      </div>

      {/* Controles de Pitch & Key Lock (termos consolidados com tradução abaixo) */}
      <div className="mx-3 mb-3 p-3 rounded-lg bg-[#0d1016] border border-[#1f2533] space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="leading-tight">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 block">
              Pitch & Key Lock
            </span>
            <span className="text-[10px] text-slate-500">(velocidade e trava de tom)</span>
          </div>
          <button
            type="button"
            onClick={onSyncSetBpm}
            className="text-[11px] font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            Usar média do set
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label htmlFor="targetBpmInput" className="leading-tight">
            <span className="text-xs text-slate-200 block">Target BPM</span>
            <span className="text-[10px] text-slate-500">(BPM alvo do set)</span>
          </label>
          <input
            id="targetBpmInput"
            type="number"
            min={60}
            max={220}
            step={0.5}
            value={targetBpm}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (Number.isFinite(v) && v >= 40 && v <= 260) onChangeTargetBpm(v);
            }}
            className="studio-input w-24 px-2.5 py-1 rounded-md text-xs font-mono tabular-nums text-right"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleKeyLock}
            className={`flex flex-col items-center justify-center px-2 py-1.5 rounded-md border transition-colors cursor-pointer ${
              keyLock
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
            }`}
          >
            <span className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap">
              {keyLock ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              Key Lock {keyLock ? 'ON' : 'OFF'}
            </span>
            <span className="text-[10px] opacity-75">(trava de tom)</span>
          </button>

          <button
            type="button"
            onClick={onToggleTraktorTint}
            className={`flex flex-col items-center justify-center px-2 py-1.5 rounded-md border transition-colors cursor-pointer ${
              traktorTint
                ? 'bg-violet-500/15 border-violet-500/35 text-violet-300'
                : 'bg-[#161b24] border-[#252d3d] text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap">
              <Palette className="w-3 h-3" />
              Cores DJ
            </span>
            <span className="text-[10px] opacity-75">(realce na tabela)</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          {keyLock
            ? 'Key Lock ativo: mantém o tom original da música ao mudar o BPM (avisa se passar de ±4%).'
            : 'Modo vinil (sem Key Lock): acelerar ou reduzir o BPM muda o tom real da faixa.'}
        </p>
      </div>
    </aside>
  );
};
