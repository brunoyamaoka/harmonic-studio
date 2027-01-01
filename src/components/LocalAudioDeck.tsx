import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Gauge,
  Loader2,
  Lock,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import type { LocalAudioAttachment, NotationMode, Track } from '../types';
import { formatDuration, formatKey, getKeyColor, transposeOpenKey } from '../lib/harmonicEngine';

interface LocalAudioDeckProps {
  track: Track;
  audio: LocalAudioAttachment;
  targetBpm: number;
  keyLock: boolean;
  notation: NotationMode;
  isAnalyzing?: boolean;
  isClassifying?: boolean;
  onAnalyzeAudio?: (trackId: string) => void;
  onClassifyAudio?: (trackId: string) => void;
  onClose: () => void;
}

export const LocalAudioDeck: React.FC<LocalAudioDeckProps> = ({
  track,
  audio,
  targetBpm,
  keyLock,
  notation,
  isAnalyzing = false,
  isClassifying = false,
  onAnalyzeAudio,
  onClassifyAudio,
  onClose,
}) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(audio.durationSec || track.playtime || 0);
  const [syncToTargetBpm, setSyncToTargetBpm] = useState(false);
  const [pitchSemitones, setPitchSemitones] = useState(0);
  const [localKeyLock, setLocalKeyLock] = useState(keyLock);

  useEffect(() => {
    setLocalKeyLock(keyLock);
  }, [keyLock]);

  const isSemitonePreview = pitchSemitones !== 0;
  const playbackRate = isSemitonePreview
    ? Math.max(0.7, Math.min(1.45, Math.pow(2, pitchSemitones / 12)))
    : syncToTargetBpm && track.bpm > 0 && targetBpm > 0
      ? Math.max(0.75, Math.min(1.25, targetBpm / track.bpm))
      : 1;

  // Native <audio> requires preservesPitch = false to hear semitone shifts
  const effectivePreservesPitch = isSemitonePreview ? false : localKeyLock;
  const shiftedSemitones = isSemitonePreview
    ? pitchSemitones
    : !localKeyLock && playbackRate !== 1
      ? Math.round(12 * Math.log2(playbackRate))
      : 0;
  const effectiveKey =
    track.openKey && shiftedSemitones !== 0
      ? transposeOpenKey(track.openKey, shiftedSemitones)
      : track.openKey;
  const effectiveBpm = track.bpm > 0 ? track.bpm * playbackRate : 0;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
    const preserve = el as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    preserve.preservesPitch = effectivePreservesPitch;
    preserve.mozPreservesPitch = effectivePreservesPitch;
    preserve.webkitPreservesPitch = effectivePreservesPitch;
  }, [playbackRate, effectivePreservesPitch]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(audio.durationSec || track.playtime || 0);
    setPitchSemitones(0);
  }, [audio.objectUrl, audio.durationSec, track.playtime]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 560;
    const height = 48;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const peaks = audio.peaks.length > 0 ? audio.peaks : Array.from({ length: 100 }, () => 0.35);
    const barW = width / peaks.length;
    const progress = duration > 0 ? currentTime / duration : 0;

    peaks.forEach((p, idx) => {
      const x = idx * barW;
      const barH = Math.max(4, p * (height - 8));
      const y = (height - barH) / 2;
      const isPlayed = idx / peaks.length <= progress;
      ctx.fillStyle = isPlayed ? '#38bdf8' : '#2c364b';
      ctx.fillRect(x + 0.5, y, Math.max(1.5, barW - 1.5), barH);
    });

    if (duration > 0) {
      track.cues.forEach((c) => {
        const ratio = Math.min(1, Math.max(0, c.startMs / 1000 / duration));
        const cx = ratio * width;
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx - 1, 0, 2, height);
      });
    }

    const px = Math.min(width - 1, Math.max(0, progress * width));
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px, 0, 2, height);
  }, [audio.peaks, currentTime, duration, track.cues]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const seekTo = (sec: number) => {
    const el = audioRef.current;
    if (!el || duration <= 0) return;
    const clamped = Math.max(0, Math.min(duration, sec));
    el.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
    seekTo(ratio * duration);
  };

  return (
    <div className="fixed bottom-4 left-4 right-4 z-40 max-w-5xl mx-auto studio-elevated rounded-xl shadow-2xl shadow-black/60 px-4 py-3 border border-sky-500/30">
      <audio
        ref={audioRef}
        src={audio.objectUrl}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (e.currentTarget.duration > 0) setDuration(e.currentTarget.duration);
        }}
        onEnded={() => setIsPlaying(false)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Pausar prévia' : 'Tocar prévia'}
            className="w-9 h-9 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => seekTo(0)}
            title="Voltar ao início (Cue)"
            aria-label="Voltar ao início"
            className="p-2 rounded-lg bg-[#11141b] border border-[#252d3e] text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-100 truncate max-w-[260px]">
                {track.title}
              </span>
              {effectiveKey && (
                <span
                  className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold text-white"
                  style={{ backgroundColor: getKeyColor(effectiveKey) }}
                  title={
                    shiftedSemitones !== 0 && track.openKey
                      ? `Tom efetivo ao vivo (${shiftedSemitones > 0 ? '+' : ''}${shiftedSemitones} st · Original: ${formatKey(track.openKey, notation)})`
                      : `Tom original: ${formatKey(effectiveKey, notation)}`
                  }
                >
                  {formatKey(effectiveKey, notation)}
                  {shiftedSemitones !== 0 && (
                    <span className="ml-1 opacity-85">
                      ({shiftedSemitones > 0 ? '+' : ''}
                      {shiftedSemitones})
                    </span>
                  )}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {track.artist} · {audio.fileName}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onAnalyzeAudio && audio.file && (
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => onAnalyzeAudio(track.id)}
              title={
                audio.analysis
                  ? `Reanalisar áudio (RMS ${audio.analysis.rmsDb} dB · Graves ${Math.round(audio.analysis.bassRatio * 100)}% · Dinâmica ${Math.round(audio.analysis.dynamics * 100)}%)`
                  : 'Analisar energia real (E1–E5) e sugerir Hot Cues estruturais'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#252d3e] bg-[#11141b] hover:bg-[#1a2030] hover:border-sky-500/40 text-[11px] text-slate-300 hover:text-sky-200 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isAnalyzing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
              ) : (
                <Activity className="w-3.5 h-3.5 text-sky-400" />
              )}
              <span>{isAnalyzing ? 'Analisando...' : 'Analisar Áudio'}</span>
            </button>
          )}

          {onClassifyAudio && audio.file && (
            <button
              type="button"
              disabled={isClassifying || isAnalyzing}
              onClick={() => onClassifyAudio(track.id)}
              title="Classificar Subgênero Psytrance, Vibe e Vocal usando recorte de 25s via gemini-decision-1"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-violet-500/35 bg-violet-500/10 hover:bg-violet-500/20 text-[11px] text-violet-200 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isClassifying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-300" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-violet-300" />
              )}
              <span>{isClassifying ? 'Classificando...' : 'IA Subgênero'}</span>
            </button>
          )}

          {/* Preview nativo de Semitons (-6..+6 st) — altera BPM junto (sem Master Tempo) */}
          <div
            className={`inline-flex items-center rounded-md border overflow-hidden text-[11px] font-mono ${
              isSemitonePreview
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                : 'bg-[#11141b] border-[#252d3e] text-slate-300'
            }`}
            title="Preview nativo de tom (-6 a +6 semitons). Altera o BPM junto (como CDJ sem Master Tempo)."
          >
            <button
              type="button"
              onClick={() => setPitchSemitones((s) => Math.max(-6, s - 1))}
              disabled={pitchSemitones <= -6}
              aria-label="Diminuir 1 semitom"
              className="px-1.5 py-1 hover:bg-[#1a2030] disabled:opacity-40 cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setPitchSemitones(0)}
              title="Clique para voltar ao tom original (0 st)"
              className="px-1.5 py-1 min-w-[44px] text-center hover:bg-[#1a2030] tabular-nums cursor-pointer"
            >
              {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} st
            </button>
            <button
              type="button"
              onClick={() => setPitchSemitones((s) => Math.min(6, s + 1))}
              disabled={pitchSemitones >= 6}
              aria-label="Aumentar 1 semitom"
              className="px-1.5 py-1 hover:bg-[#1a2030] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isSemitonePreview) setPitchSemitones(0);
              setLocalKeyLock((v) => !v);
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-mono transition-colors cursor-pointer ${
              effectivePreservesPitch
                ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                : 'bg-[#11141b] border-[#252d3e] text-slate-400 hover:text-slate-200'
            }`}
            title={
              effectivePreservesPitch
                ? 'Master Tempo (Key Lock) LIGADO — mantém o tom ao mudar BPM'
                : 'Master Tempo (Key Lock) DESLIGADO — tom varia junto com o BPM (vinil)'
            }
          >
            {effectivePreservesPitch ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span>MT</span>
          </button>

          {track.bpm > 0 && (
            <button
              type="button"
              onClick={() => {
                setPitchSemitones(0);
                setSyncToTargetBpm((s) => !s);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors cursor-pointer ${
                isSemitonePreview
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : syncToTargetBpm
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-[#11141b] border-[#252d3e] text-slate-400 hover:text-slate-200'
              }`}
              title="Sincronizar velocidade com o Target BPM (BPM alvo)"
            >
              <Gauge className="w-3.5 h-3.5" />
              {isSemitonePreview
                ? `${effectiveBpm.toFixed(1)} BPM (${(playbackRate * 100).toFixed(1)}%)`
                : syncToTargetBpm
                  ? `Sync ${targetBpm} BPM (${(playbackRate * 100).toFixed(1)}%)`
                  : `${track.bpm} BPM (100%)`}
            </button>
          )}

          <span className="font-mono text-xs text-slate-300 tabular-nums">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar deck de áudio"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#232b3b] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Forma de Onda Clicável */}
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className="w-full h-12 rounded-md bg-[#0b0d11] border border-[#202736] cursor-pointer block"
      />

      {/* Botões de Cue Points */}
      {track.cues.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-slate-400 mr-1">
            <strong className="uppercase tracking-wider">Hot Cues</strong>{' '}
            <span className="text-slate-500">(pontos de marcação)</span>
          </span>
          {track.cues.map((c, idx) => {
            const isGrid = c.typeLabel === 'Grid' || /^autogrid$/i.test((c.name || '').trim());
            return (
              <button
                key={`${c.name}_${idx}`}
                type="button"
                onClick={() => {
                  seekTo(c.startMs / 1000);
                  if (!isPlaying) void togglePlay();
                }}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] transition-colors cursor-pointer ${
                  isGrid
                    ? 'bg-[#0e151f] hover:bg-sky-500/15 border-sky-500/25 text-sky-200/80'
                    : 'bg-[#11141b] hover:bg-amber-500/15 border-[#252d3e] hover:border-amber-500/40 text-slate-200'
                }`}
              >
                <span className={`font-mono text-[10px] font-bold ${isGrid ? 'text-sky-400' : 'text-amber-400'}`}>
                  {isGrid ? 'GRID' : c.hotcue ? `#${c.hotcue}` : `C${idx + 1}`}
                </span>
                <span>{c.name}</span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {formatDuration(c.startMs / 1000)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
