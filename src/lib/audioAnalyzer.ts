import type { AudioAnalysisSummary, CuePoint } from '../types';

const ANALYSIS_CACHE_KEY = 'harmonic_studio_audio_analysis_cache_v1';
const MAX_CACHE_ENTRIES = 250;

export interface CachedAudioAnalysis {
  energy: number;
  rmsDb: number;
  bassRatio: number;
  dynamics: number;
  suggestedCues: CuePoint[];
  analyzedAt: number;
}

export interface DecodedAudioAnalysis {
  durationSec: number;
  peaks: number[];
  analysis: CachedAudioAnalysis;
  summary: AudioAnalysisSummary;
}

let analyzerCtx: AudioContext | null = null;

function ensureAnalyzerCtx(): AudioContext | null {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!analyzerCtx) analyzerCtx = new Ctor();
  return analyzerCtx;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function makeCacheKey(file: File): string {
  return `${file.name.trim().toLowerCase()}|${file.size}|${file.lastModified}`;
}

function loadAnalysisCache(): Record<string, CachedAudioAnalysis> {
  try {
    const raw = localStorage.getItem(ANALYSIS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedAudioAnalysis>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAnalysisCache(cache: Record<string, CachedAudioAnalysis>) {
  try {
    const entries = Object.entries(cache);
    if (entries.length > MAX_CACHE_ENTRIES) {
      entries.sort((a, b) => (b[1].analyzedAt || 0) - (a[1].analyzedAt || 0));
      cache = Object.fromEntries(entries.slice(0, MAX_CACHE_ENTRIES));
    }
    localStorage.setItem(ANALYSIS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedAudioAnalysis(file: File): CachedAudioAnalysis | null {
  const cache = loadAnalysisCache();
  return cache[makeCacheKey(file)] ?? null;
}

function extractWaveformPeaks(channel: Float32Array, barCount: number): number[] {
  const blockSize = Math.max(1, Math.floor(channel.length / barCount));
  const peaks: number[] = [];
  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    let maxVal = 0;
    const step = Math.max(1, Math.floor(blockSize / 64));
    for (let j = 0; j < blockSize && start + j < channel.length; j += step) {
      const v = Math.abs(channel[start + j]);
      if (v > maxVal) maxVal = v;
    }
    peaks.push(clamp(maxVal, 0.06, 1));
  }
  return peaks;
}

function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  const idx = clamp(Math.floor(p * (sortedValues.length - 1)), 0, sortedValues.length - 1);
  return sortedValues[idx];
}

function makeCue(name: string, startSec: number, hotcue: number, bpm: number): CuePoint {
  const clampedSec = Math.max(0, startSec);
  const startMs = Math.round(clampedSec * 1000);
  const beat = bpm > 0 ? Math.round(clampedSec * (bpm / 60)) : 0;
  return {
    name,
    startMs,
    typeLabel: 'Cue',
    hotcue,
    beat,
    bar: bpm > 0 ? Math.floor(beat / 4) + 1 : 1,
  };
}

function snapToPhrase(sec: number, bpm: number, durationSec: number): number {
  if (bpm <= 0 || bpm < 60 || bpm > 220) return clamp(sec, 0, Math.max(0, durationSec - 1));
  const barSec = (60 / bpm) * 4;
  const snapped = Math.round(sec / barSec) * barSec;
  return clamp(snapped, 0, Math.max(0, durationSec - 1));
}

/**
 * Analyzes a decoded AudioBuffer entirely in-browser using Web Audio samples:
 * - RMS loudness (dBFS)
 * - Low-frequency / bass energy ratio (~180 Hz 2-pole IIR low-pass)
 * - Dynamic punch / contrast across 0.5s structural frames
 * - Automatic structural Hot Cues (Intro, Drop, Break, Outro)
 */
export function analyzeAudioBuffer(buffer: AudioBuffer, bpm = 0): CachedAudioAnalysis {
  const sampleRate = buffer.sampleRate || 44100;
  const durationSec = buffer.duration || 0;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const totalSamples = left.length;

  // Stride downsampling for fast DSP (~11-22 kHz effective rate)
  const stride = sampleRate >= 40000 ? 4 : sampleRate >= 20000 ? 2 : 1;
  const effRate = sampleRate / stride;

  // 0.5 second structural analysis frames
  const frameSec = 0.5;
  const samplesPerFrame = Math.max(256, Math.floor(sampleRate * frameSec));
  const frameCount = Math.max(1, Math.floor(totalSamples / samplesPerFrame));

  // Two cascaded 1-pole low-pass filters at 180 Hz for clean sub/kick isolation
  const rc = 1 / (2 * Math.PI * 180);
  const dt = 1 / effRate;
  const alpha = dt / (rc + dt);
  let lp1 = 0;
  let lp2 = 0;

  const frameRms: number[] = new Array(frameCount);
  const frameBass: number[] = new Array(frameCount);
  const frameCrest: number[] = new Array(frameCount);

  for (let f = 0; f < frameCount; f++) {
    const start = f * samplesPerFrame;
    const end = Math.min(totalSamples, start + samplesPerFrame);
    let sumSq = 0;
    let bassSumSq = 0;
    let peak = 0;
    let count = 0;

    for (let i = start; i < end; i += stride) {
      const s = right ? (left[i] + right[i]) * 0.5 : left[i];
      const absS = Math.abs(s);
      if (absS > peak) peak = absS;
      sumSq += s * s;

      lp1 += alpha * (s - lp1);
      lp2 += alpha * (lp1 - lp2);
      bassSumSq += lp2 * lp2;
      count++;
    }

    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    const bass = count > 0 ? Math.sqrt(bassSumSq / count) : 0;
    frameRms[f] = rms;
    frameBass[f] = bass;
    frameCrest[f] = rms > 0.002 ? Math.min(12, peak / rms) : 0;
  }

  // Filter out silence frames when computing track energy
  const sortedRms = [...frameRms].sort((a, b) => a - b);
  const p95Rms = Math.max(0.001, percentile(sortedRms, 0.95));
  const silenceThreshold = p95Rms * 0.12;

  const activeRms: number[] = [];
  const activeBassRatios: number[] = [];
  const activeCrests: number[] = [];

  for (let f = 0; f < frameCount; f++) {
    if (frameRms[f] >= silenceThreshold) {
      activeRms.push(frameRms[f]);
      activeBassRatios.push(clamp(frameBass[f] / Math.max(0.0001, frameRms[f]), 0, 1));
      activeCrests.push(frameCrest[f]);
    }
  }

  const sortedActiveRms = [...activeRms].sort((a, b) => a - b);
  const bodyRms =
    sortedActiveRms.length > 0
      ? (percentile(sortedActiveRms, 0.75) * 0.65 + percentile(sortedActiveRms, 0.5) * 0.35)
      : 0.05;
  const rmsDb = Number((20 * Math.log10(Math.max(1e-5, bodyRms))).toFixed(1));

  const meanBassRatio =
    activeBassRatios.length > 0
      ? activeBassRatios.reduce((acc, v) => acc + v, 0) / activeBassRatios.length
      : 0.35;

  // Dynamic contrast: combines P90-P25 energy spread + rhythmic frame-to-frame flux
  const p90 = percentile(sortedActiveRms, 0.9);
  const p25 = percentile(sortedActiveRms, 0.25);
  const spreadNorm = clamp((p90 - p25) / Math.max(0.001, p90), 0, 1);

  let bassFluxSum = 0;
  for (let f = 1; f < frameCount; f++) {
    bassFluxSum += Math.abs(frameBass[f] - frameBass[f - 1]);
  }
  const avgBassFlux = frameCount > 1 ? bassFluxSum / (frameCount - 1) / Math.max(0.001, p95Rms) : 0;
  const meanCrest =
    activeCrests.length > 0
      ? activeCrests.reduce((acc, v) => acc + v, 0) / activeCrests.length
      : 4;
  // Punchier club tracks tend to have tight-to-medium crest + strong bass presence + clear drop contrast
  const punchFactor = clamp(1 - Math.abs(meanCrest - 4.2) / 5.5, 0, 1);
  const dynamics = Number(clamp(spreadNorm * 0.45 + clamp(avgBassFlux * 3.5, 0, 1) * 0.35 + punchFactor * 0.2, 0, 1).toFixed(2));

  // Composite Energy Score (0..1) -> E1..E5
  const rmsNorm = clamp((rmsDb + 24) / 16, 0, 1); // -24 dBFS -> 0, -8 dBFS -> 1
  const bassNorm = clamp((meanBassRatio - 0.18) / 0.48, 0, 1);
  const composite = rmsNorm * 0.52 + bassNorm * 0.3 + dynamics * 0.18;

  let energy = 3;
  if (composite < 0.24) energy = 1;
  else if (composite < 0.42) energy = 2;
  else if (composite < 0.6) energy = 3;
  else if (composite < 0.78) energy = 4;
  else energy = 5;

  // Structural Hot Cues detection (Intro, Drop, Break, Outro)
  const suggestedCues = detectStructuralCues(frameRms, frameBass, frameSec, durationSec, bpm);

  return {
    energy,
    rmsDb,
    bassRatio: Number(meanBassRatio.toFixed(2)),
    dynamics,
    suggestedCues,
    analyzedAt: Date.now(),
  };
}

function detectStructuralCues(
  frameRms: number[],
  frameBass: number[],
  frameSec: number,
  durationSec: number,
  bpm: number
): CuePoint[] {
  const n = frameRms.length;
  if (n < 12 || durationSec < 20) {
    return [makeCue('Intro', 0, 1, bpm)];
  }

  // Smooth combined energy (RMS + extra weight on bass for club structure)
  const raw = frameRms.map((r, i) => r * 0.65 + frameBass[i] * 0.35);
  const sorted = [...raw].sort((a, b) => a - b);
  const refHigh = Math.max(0.001, percentile(sorted, 0.92));
  const norm = raw.map((v) => clamp(v / refHigh, 0, 1.2));

  // Moving average helper
  const windowAvg = (startIdx: number, endIdx: number): number => {
    const s = clamp(startIdx, 0, n - 1);
    const e = clamp(endIdx, s + 1, n);
    let sum = 0;
    for (let i = s; i < e; i++) sum += norm[i];
    return sum / (e - s);
  };

  // 1. Intro: first audible frame above 14% of reference high
  let introIdx = 0;
  for (let i = 0; i < Math.floor(n * 0.25); i++) {
    if (norm[i] >= 0.14) {
      introIdx = i;
      break;
    }
  }
  const introSec = snapToPhrase(introIdx * frameSec, bpm, durationSec);

  // 2. Drop: biggest upward energy+bass jump between 12% and 62% of track
  const dropStart = Math.max(introIdx + 8, Math.floor(n * 0.12));
  const dropEnd = Math.min(n - 16, Math.floor(n * 0.62));
  let bestDropIdx = Math.floor(n * 0.25);
  let bestDropScore = -Infinity;

  for (let i = dropStart; i < dropEnd; i++) {
    const prevAvg = windowAvg(i - 12, i); // previous 6s
    const nextAvg = windowAvg(i, i + 16); // next 8s
    const bassAfter =
      frameBass.slice(i, Math.min(n, i + 16)).reduce((a, b) => a + b, 0) /
      Math.max(1, Math.min(n, i + 16) - i) /
      Math.max(0.001, refHigh);
    const jump = nextAvg - prevAvg;
    const score = jump * 1.4 + nextAvg * 0.6 + bassAfter * 0.5;
    if (score > bestDropScore && nextAvg >= 0.55) {
      bestDropScore = score;
      bestDropIdx = i;
    }
  }
  const dropSec = snapToPhrase(bestDropIdx * frameSec, bpm, durationSec);

  // 3. Break: lowest sustained energy valley after Drop (between drop + 16s and 82%)
  const breakStart = Math.min(n - 12, bestDropIdx + Math.round(16 / frameSec));
  const breakEnd = Math.min(n - 8, Math.floor(n * 0.82));
  let bestBreakIdx = -1;
  let lowestValley = Infinity;

  for (let i = breakStart; i < breakEnd; i++) {
    const avg = windowAvg(i, i + 12); // 6s valley
    if (avg < lowestValley) {
      lowestValley = avg;
      bestBreakIdx = i;
    }
  }
  const breakSec =
    bestBreakIdx >= 0
      ? snapToPhrase(bestBreakIdx * frameSec, bpm, durationSec)
      : snapToPhrase(durationSec * 0.58, bpm, durationSec);

  // 4. Outro: final sustained decline in last 30% of track
  const outroStart = Math.floor(n * 0.68);
  const outroEnd = Math.floor(n * 0.94);
  let outroIdx = Math.floor(n * 0.82);
  for (let i = outroStart; i < outroEnd; i++) {
    const before = windowAvg(i - 10, i);
    const after = windowAvg(i, i + 14);
    if (before >= 0.55 && after <= 0.52) {
      outroIdx = i;
      break;
    }
  }
  const outroSec = snapToPhrase(outroIdx * frameSec, bpm, durationSec);

  // Deduplicate cues that are too close (< 8s) and assign Hot Cue numbers 1..4
  const rawCues: Array<{ name: string; sec: number }> = [
    { name: 'Intro', sec: introSec },
    { name: 'Drop', sec: dropSec },
    { name: 'Break', sec: breakSec },
    { name: 'Outro', sec: outroSec },
  ].sort((a, b) => a.sec - b.sec);

  const filtered: CuePoint[] = [];
  for (const c of rawCues) {
    const last = filtered[filtered.length - 1];
    if (last && Math.abs(c.sec - last.startMs / 1000) < 8) continue;
    filtered.push(makeCue(c.name, c.sec, filtered.length + 1, bpm));
  }

  return filtered;
}

/**
 * Decodes an audio file once to extract waveform peaks + real Energy (E1–E5) + structural Hot Cues.
 * Results are cached locally in localStorage by file signature (name + size + lastModified).
 */
export async function decodeAndAnalyzeAudioFile(
  file: File,
  bpm = 0,
  options?: { barCount?: number; forceReanalyze?: boolean }
): Promise<DecodedAudioAnalysis> {
  const barCount = options?.barCount ?? 130;
  const ctx = ensureAnalyzerCtx();
  if (!ctx) {
    const fallback: CachedAudioAnalysis = {
      energy: 3,
      rmsDb: -14,
      bassRatio: 0.35,
      dynamics: 0.5,
      suggestedCues: [],
      analyzedAt: Date.now(),
    };
    return {
      durationSec: 0,
      peaks: Array.from({ length: barCount }, () => 0.35),
      analysis: fallback,
      summary: {
        energy: fallback.energy,
        rmsDb: fallback.rmsDb,
        bassRatio: fallback.bassRatio,
        dynamics: fallback.dynamics,
        analyzedAt: fallback.analyzedAt,
        fromCache: false,
      },
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  const peaks = extractWaveformPeaks(decoded.getChannelData(0), barCount);

  const cacheKey = makeCacheKey(file);
  const cache = loadAnalysisCache();
  const cached = !options?.forceReanalyze ? cache[cacheKey] : undefined;

  if (cached) {
    return {
      durationSec: decoded.duration,
      peaks,
      analysis: cached,
      summary: {
        energy: cached.energy,
        rmsDb: cached.rmsDb,
        bassRatio: cached.bassRatio,
        dynamics: cached.dynamics,
        analyzedAt: cached.analyzedAt,
        fromCache: true,
      },
    };
  }

  const analysis = analyzeAudioBuffer(decoded, bpm);
  cache[cacheKey] = analysis;
  saveAnalysisCache(cache);

  return {
    durationSec: decoded.duration,
    peaks,
    analysis,
    summary: {
      energy: analysis.energy,
      rmsDb: analysis.rmsDb,
      bassRatio: analysis.bassRatio,
      dynamics: analysis.dynamics,
      analyzedAt: analysis.analyzedAt,
      fromCache: false,
    },
  };
}
