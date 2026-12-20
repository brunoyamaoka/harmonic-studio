import React, { useMemo, useState } from 'react';
import { Check, Copy, Image as ImageIcon, Share2, X } from 'lucide-react';
import type { NotationMode, SetScorecard, SetlistItem, Track } from '../types';
import { formatDuration, formatKey, getKeyColor } from '../lib/harmonicEngine';

interface CreatorKitModalProps {
  isOpen: boolean;
  djName: string;
  setTitle: string;
  setlist: SetlistItem[];
  trackMap: Map<string, Track>;
  scorecard: SetScorecard;
  notation: NotationMode;
  onChangeDjName: (name: string) => void;
  onChangeSetTitle: (title: string) => void;
  onClose: () => void;
}

export const CreatorKitModal: React.FC<CreatorKitModalProps> = ({
  isOpen,
  djName,
  setTitle,
  setlist,
  trackMap,
  scorecard,
  notation,
  onChangeDjName,
  onChangeSetTitle,
  onClose,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const orderedTracks = useMemo(() => {
    let elapsed = 0;
    return setlist
      .map((item) => trackMap.get(item.trackId))
      .filter((t): t is Track => Boolean(t))
      .map((track, idx) => {
        const ts = formatDuration(elapsed);
        elapsed += Math.max(120, Math.round((track.playtime || 240) * 0.78));
        return { index: idx + 1, timestamp: ts, track };
      });
  }, [setlist, trackMap]);

  const genres = useMemo(() => {
    const set = new Set<string>();
    orderedTracks.forEach(({ track }) => {
      if (track.genre) set.add(track.genre.replace(/[^a-zA-Z0-9]/g, ''));
    });
    return Array.from(set).slice(0, 6);
  }, [orderedTracks]);

  const youtubeText = useMemo(() => {
    const header = `${setTitle || 'Set Harmônico'}${djName ? ` | Mixado por ${djName}` : ''}`;
    const meta = `BPM Médio: ${scorecard.avgBpm || '—'} · Fluidez Harmônica: ${scorecard.fluency}% · ${orderedTracks.length} Faixas`;
    const list = orderedTracks
      .map((r) => `${r.timestamp} ${r.track.artist} - ${r.track.title}`)
      .join('\n');
    return `${header}\n${meta}\n\nTracklist:\n${list}`;
  }, [setTitle, djName, scorecard, orderedTracks]);

  const instagramText = useMemo(() => {
    const tags = ['#DJSet', '#MixagemHarmonica', '#MusicaEletronica', ...genres.map((g) => `#${g}`)].join(' ');
    const preview = orderedTracks
      .slice(0, 8)
      .map((r) => `${String(r.index).padStart(2, '0')}. ${r.track.artist} — ${r.track.title}`)
      .join('\n');
    return `${setTitle || 'Novo Set'}${djName ? ` por ${djName}` : ''}\n${orderedTracks.length} faixas · ${formatDuration(scorecard.totalDurationSec)} · ${scorecard.fluency}% fluidez harmônica\n\nDestaques:\n${preview}\n\n${tags}`;
  }, [setTitle, djName, orderedTracks, scorecard, genres]);

  const boothText = useMemo(() => {
    const header = `COLA DE CABINE · ${setTitle || 'Set Harmônico'} (${orderedTracks.length} faixas · ${formatDuration(scorecard.totalDurationSec)})`;
    const lines = setlist
      .map((item, idx) => {
        const t = trackMap.get(item.trackId);
        if (!t) return null;
        const k = formatKey(t.openKey, notation);
        const firstCue = t.cues[0]
          ? ` · Cue1: ${formatDuration(Math.round(t.cues[0].startMs / 1000))}${t.cues[0].name ? ` (${t.cues[0].name})` : ''}`
          : '';
        const note = item.customNote ? ` · Nota: ${item.customNote}` : '';
        return `${String(idx + 1).padStart(2, '0')}. ${t.artist} - ${t.title} [${t.bpm ? t.bpm.toFixed(0) : '—'} BPM | ${k}]${firstCue}${note}`;
      })
      .filter(Boolean)
      .join('\n');
    return `${header}\n\n${lines}`;
  }, [setTitle, orderedTracks.length, scorecard.totalDurationSec, setlist, trackMap, notation]);

  const pressKitText = useMemo(() => {
    const bpmRange =
      scorecard.minBpm > 0 && scorecard.maxBpm > 0
        ? `${Math.round(scorecard.minBpm)}–${Math.round(scorecard.maxBpm)} BPM`
        : `${scorecard.avgBpm || '—'} BPM`;
    const styleLine = genres.length > 0 ? genres.join(', ') : 'Eletrônica / Club';
    return `${setTitle || 'Novo Set'}${djName ? ` — ${djName}` : ''}\nDuração: ${formatDuration(scorecard.totalDurationSec)} · ${orderedTracks.length} faixas · ${bpmRange}\nEstilos: ${styleLine} · Fluidez Harmônica: ${scorecard.fluency}%\n\nPreparado no Harmonic Studio com transições harmônicas e curva de energia planejada para pista.`;
  }, [setTitle, djName, scorecard, orderedTracks.length, genres]);

  const copyBlock = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const downloadCardPNG = (format: 'ig' | 'yt') => {
    const width = format === 'ig' ? 1080 : 1920;
    const height = format === 'ig' ? 1350 : 1080;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#090c12');
    bg.addColorStop(0.55, '#111827');
    bg.addColorStop(1, '#0b1120');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(width * 0.85, height * 0.15, 20, width * 0.85, height * 0.15, width * 0.45);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const pad = format === 'ig' ? 76 : 96;
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 24px monospace';
    ctx.fillText((djName || 'HARMONIC STUDIO').toUpperCase(), pad, pad + 18);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 ${format === 'ig' ? 58 : 66}px sans-serif`;
    ctx.fillText((setTitle || 'Jornada Harmônica').slice(0, 34), pad, pad + 92);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 26px monospace';
    ctx.fillText(
      `${orderedTracks.length} FAIXAS  ·  ${scorecard.avgBpm || '—'} BPM  ·  ${scorecard.fluency}% FLUIDEZ  ·  ${formatDuration(scorecard.totalDurationSec)}`,
      pad,
      pad + 144
    );

    const startY = pad + 215;
    const maxRows = format === 'ig' ? 14 : 11;
    const rowH = format === 'ig' ? 68 : 64;
    orderedTracks.slice(0, maxRows).forEach((r, idx) => {
      const y = startY + idx * rowH;
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(pad, y - 34, width - pad * 2, rowH - 12);

      const keyColor = getKeyColor(r.track.openKey);
      ctx.fillStyle = keyColor;
      ctx.fillRect(pad + 16, y - 22, 62, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px monospace';
      ctx.fillText(formatKey(r.track.openKey, notation), pad + 28, y + 2);

      ctx.fillStyle = '#f1f5f9';
      ctx.font = '600 25px sans-serif';
      const label = `${String(r.index).padStart(2, '0')}. ${r.track.artist} — ${r.track.title}`;
      ctx.fillText(label.slice(0, format === 'ig' ? 46 : 74), pad + 98, y + 2);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 21px monospace';
      ctx.fillText(r.timestamp, width - pad - 104, y + 2);
    });

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `HarmonicStudio_${format === 'ig' ? 'IG_1080x1350' : 'YT_1920x1080'}.png`;
    a.click();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="studio-surface rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-violet-400" />
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">Release Toolkit</h2>
              <p className="text-xs text-slate-400">
                Tracklists (YouTube/Mixcloud/Instagram), Cola de Cabine, Press Kit e cards PNG em alta resolução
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Nome do DJ / Projeto</label>
              <input
                type="text"
                value={djName}
                onChange={(e) => onChangeDjName(e.target.value)}
                placeholder="ex: DJ Nova"
                className="studio-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Título do Set</label>
              <input
                type="text"
                value={setTitle}
                onChange={(e) => onChangeSetTitle(e.target.value)}
                placeholder="Jornada Harmônica 01"
                className="studio-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0d1016] border border-[#1f2533] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-100">Cards de Tracklist em Alta Resolução</div>
              <div className="text-[11px] text-slate-400">
                Gere imagens PNG prontas com estatísticas do set e cores de cada tonalidade
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={orderedTracks.length === 0}
                onClick={() => downloadCardPNG('ig')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/35 text-violet-200 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Instagram (1080×1350)
              </button>
              <button
                type="button"
                disabled={orderedTracks.length === 0}
                onClick={() => downloadCardPNG('yt')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                YouTube (1920×1080)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Capítulos YouTube / Mixcloud</span>
                <button
                  type="button"
                  onClick={() => void copyBlock('yt', youtubeText)}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {copiedKey === 'yt' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'yt' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <textarea
                readOnly
                rows={9}
                value={youtubeText}
                className="studio-input w-full rounded-xl p-3 text-[11px] font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Legenda Instagram & Hashtags</span>
                <button
                  type="button"
                  onClick={() => void copyBlock('ig', instagramText)}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {copiedKey === 'ig' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'ig' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <textarea
                readOnly
                rows={9}
                value={instagramText}
                className="studio-input w-full rounded-xl p-3 text-[11px] font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Cola de Cabine (BPM · Key · Cue1 · Nota)</span>
                <button
                  type="button"
                  onClick={() => void copyBlock('booth', boothText)}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {copiedKey === 'booth' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'booth' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <textarea
                readOnly
                rows={7}
                value={boothText}
                className="studio-input w-full rounded-xl p-3 text-[11px] font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Resumo Press Kit / Contratante</span>
                <button
                  type="button"
                  onClick={() => void copyBlock('press', pressKitText)}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {copiedKey === 'press' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'press' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <textarea
                readOnly
                rows={7}
                value={pressKitText}
                className="studio-input w-full rounded-xl p-3 text-[11px] font-mono"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
