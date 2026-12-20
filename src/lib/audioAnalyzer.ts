import type { AudioAnalysisSummary, CuePoint, Track, VibeTag } from '../types';

const ANALYSIS_CACHE_KEY = 'harmonic_studio_audio_analysis_cache_v2';
const MAX_CACHE_ENTRIES = 250;

export interface CachedAudioAnalysis {
  energy: number;
  rmsDb: number;
  bassRatio: number;
  dynamics: number;
  vocalRatio: number;
  detectedBpm: number;
  detectedOpenKey: string | null;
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

// Pitch class (0=C..11=B) -> Open Key codes (matches harmonicEngine.ts)
const MAJOR_PC_TO_OPENKEY = ['1d', '8d', '3d', '10d', '5d', '12d', '7d', '2d', '9d', '4d', '11d', '6d'];
const MINOR_PC_TO_OPENKEY = ['10m', '5m', '12m', '7m', '2m', '9m', '4m', '11m', '6m', '1m', '8m', '3m'];

// Krumhansl-Schmuckler tonal profiles (C..B)
const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

/**
 * Estimates BPM from an AudioBuffer using onset-flux autocorrelation on the active core (20%–70%).
 * Designed for electronic / DJ tracks (70–185 BPM) with octave disambiguation favoring 118–154 BPM.
 */
export function detectBpmFromBuffer(buffer: AudioBuffer): number {
  const sr = buffer.sampleRate || 44100;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const totalSamples = left.length;
  if (totalSamples < sr * 10) return 0;

  // Analyze up to 75 seconds from the active core (skipping quiet intros/outros)
  const startSample = Math.floor(totalSamples * 0.22);
  const maxSamples = Math.min(totalSamples - startSample, Math.floor(sr * 75));
  const hopSec = 0.01; // 100 Hz onset envelope
  const hopSamples = Math.max(64, Math.floor(sr * hopSec));
  const frameCount = Math.floor(maxSamples / hopSamples);
  if (frameCount < 400) return 0;

  const stride = sr >= 40000 ? 4 : sr >= 20000 ? 2 : 1;
  const effRate = sr / stride;
  // Low-pass ~220 Hz to focus on kick/bass transients
  const rc = 1 / (2 * Math.PI * 220);
  const dt = 1 / effRate;
  const alpha = dt / (rc + dt);
  let lp = 0;

  const env = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    const base = startSample + f * hopSamples;
    let sumSq = 0;
    let cnt = 0;
    for (let i = 0; i < hopSamples; i += stride) {
      const idx = base + i;
      const s = right ? (left[idx] + right[idx]) * 0.5 : left[idx];
      lp += alpha * (s - lp);
      sumSq += lp * lp;
      cnt++;
    }
    env[f] = cnt > 0 ? Math.sqrt(sumSq / cnt) : 0;
  }

  // Half-wave rectified onset flux
  const flux = new Float32Array(frameCount);
  let meanFlux = 0;
  for (let f = 1; f < frameCount; f++) {
    const d = env[f] - env[f - 1];
    flux[f] = d > 0 ? d : 0;
    meanFlux += flux[f];
  }
  meanFlux /= frameCount;
  for (let f = 0; f < frameCount; f++) {
    flux[f] = Math.max(0, flux[f] - meanFlux * 0.65);
  }

  // Autocorrelation for lags corresponding to 70..185 BPM
  const minLag = Math.floor((60 / 185) / hopSec); // ~32
  const maxLag = Math.ceil((60 / 70) / hopSec); // ~86
  const scores = new Float32Array(maxLag + 1);

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const limit = frameCount - lag;
    for (let i = 0; i < limit; i++) {
      sum += flux[i] * flux[i + lag];
    }
    const bpm = 60 / (lag * hopSec);
    // Gentle DJ tempo prior favoring 118..154 BPM to avoid half-time/double-time confusion
    const prior = bpm >= 118 && bpm <= 154 ? 1.18 : bpm >= 95 && bpm <= 165 ? 1.05 : 0.9;
    scores[lag] = (sum / limit) * prior;
  }

  let bestLag = minLag;
  let bestScore = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (scores[lag] > bestScore) {
      bestScore = scores[lag];
      bestLag = lag;
    }
  }
  if (bestScore <= 0) return 0;

  // Parabolic interpolation for sub-lag precision
  let refinedLag = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const y0 = scores[bestLag - 1];
    const y1 = scores[bestLag];
    const y2 = scores[bestLag + 1];
    const denom = 2 * (2 * y1 - y0 - y2);
    if (Math.abs(denom) > 1e-9) {
      refinedLag = bestLag + clamp((y2 - y0) / denom, -0.5, 0.5);
    }
  }

  let bpm = 60 / (refinedLag * hopSec);
  // Octave fold into typical DJ range if clearly half-time
  if (bpm < 92 && bpm * 2 <= 168) bpm *= 2;
  else if (bpm > 176) bpm /= 2;

  return Number(bpm.toFixed(1));
}

/**
 * Estimates musical Key (Open Key code) using a 12-bin Goertzel Chromagram across C2–B5
 * matched against Krumhansl-Schmuckler major & minor key profiles.
 */
export function detectKeyFromBuffer(buffer: AudioBuffer): string | null {
  const sr = buffer.sampleRate || 44100;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const totalSamples = left.length;
  if (totalSamples < sr * 8) return null;

  const stride = sr >= 40000 ? 4 : sr >= 20000 ? 2 : 1;
  const effRate = sr / stride;
  const windowSamples = Math.min(4096, Math.floor(effRate * 0.25));
  if (windowSamples < 512) return null;

  // Precompute Goertzel coefficients for 4 octaves (MIDI 36=C2 .. 83=B5)
  const noteCoeffs: Array<{ pc: number; coeff: number }> = [];
  for (let midi = 36; midi <= 83; midi++) {
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    if (freq >= effRate * 0.45) continue;
    const omega = (2 * Math.PI * freq) / effRate;
    noteCoeffs.push({ pc: midi % 12, coeff: 2 * Math.cos(omega) });
  }

  // Sample 32 evenly spaced frames across 15%..85% of the track
  const frameCount = 32;
  const startPos = Math.floor(totalSamples * 0.15);
  const endPos = Math.floor(totalSamples * 0.85) - windowSamples * stride;
  if (endPos <= startPos) return null;

  const chroma = new Float64Array(12);
  const frameBuf = new Float32Array(windowSamples);
  // Precompute Hann window
  const hann = new Float32Array(windowSamples);
  for (let i = 0; i < windowSamples; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (windowSamples - 1)));
  }

  for (let f = 0; f < frameCount; f++) {
    const offset = startPos + Math.floor((f / Math.max(1, frameCount - 1)) * (endPos - startPos));
    let energy = 0;
    for (let i = 0; i < windowSamples; i++) {
      const idx = offset + i * stride;
      const s = right ? (left[idx] + right[idx]) * 0.5 : left[idx];
      const w = s * hann[i];
      frameBuf[i] = w;
      energy += w * w;
    }
    if (energy < 1e-4) continue;

    for (const { pc, coeff } of noteCoeffs) {
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < windowSamples; i++) {
        const s0 = frameBuf[i] + coeff * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
      if (power > 0) chroma[pc] += Math.sqrt(power);
    }
  }

  // Normalize chromagram
  let meanC = 0;
  for (let i = 0; i < 12; i++) meanC += chroma[i];
  meanC /= 12;
  if (meanC <= 1e-6) return null;

  const pearson = (profile: number[], shift: number): number => {
    let meanP = 0;
    for (let i = 0; i < 12; i++) meanP += profile[i];
    meanP /= 12;

    let num = 0;
    let denC = 0;
    let denP = 0;
    for (let i = 0; i < 12; i++) {
      const dc = chroma[(i + shift) % 12] - meanC;
      const dp = profile[i] - meanP;
      num += dc * dp;
      denC += dc * dc;
      denP += dp * dp;
    }
    const den = Math.sqrt(denC * denP);
    return den > 1e-9 ? num / den : -1;
  };

  let bestCorr = -Infinity;
  let bestKey: string | null = null;
  for (let root = 0; root < 12; root++) {
    const corrMaj = pearson(KS_MAJOR, root);
    if (corrMaj > bestCorr) {
      bestCorr = corrMaj;
      bestKey = MAJOR_PC_TO_OPENKEY[root];
    }
    const corrMin = pearson(KS_MINOR, root);
    if (corrMin > bestCorr) {
      bestCorr = corrMin;
      bestKey = MINOR_PC_TO_OPENKEY[root];
    }
  }

  return bestCorr >= 0.25 ? bestKey : null;
}

/**
 * Analyzes a decoded AudioBuffer entirely in-browser using Web Audio samples:
 * - RMS loudness (dBFS)
 * - Low-frequency / bass energy ratio (~180 Hz 2-pole IIR low-pass)
 * - Mid-band vocal presence ratio (~300 Hz–3 kHz)
 * - Dynamic punch / contrast across 0.5s structural frames
 * - Automatic structural Hot Cues (Intro, Drop, Break, Outro)
 * - Optional BPM & Key detection fallback when tags are missing
 */
export function analyzeAudioBuffer(
  buffer: AudioBuffer,
  bpm = 0,
  opts?: { detectBpm?: boolean; detectKey?: boolean }
): CachedAudioAnalysis {
  const sampleRate = buffer.sampleRate || 44100;
  const durationSec = buffer.duration || 0;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const totalSamples = left.length;

  const stride = sampleRate >= 40000 ? 4 : sampleRate >= 20000 ? 2 : 1;
  const effRate = sampleRate / stride;

  const frameSec = 0.5;
  const samplesPerFrame = Math.max(256, Math.floor(sampleRate * frameSec));
  const frameCount = Math.max(1, Math.floor(totalSamples / samplesPerFrame));

  // Two cascaded 1-pole low-pass filters at 180 Hz for sub/kick isolation
  const rcBass = 1 / (2 * Math.PI * 180);
  const dt = 1 / effRate;
  const alphaBass = dt / (rcBass + dt);
  let lp1 = 0;
  let lp2 = 0;

  // Band-pass (300 Hz HP -> 3000 Hz LP) for vocal/mid presence
  const rcHp = 1 / (2 * Math.PI * 300);
  const alphaHp = rcHp / (rcHp + dt);
  const rcLpMid = 1 / (2 * Math.PI * 3000);
  const alphaLpMid = dt / (rcLpMid + dt);
  let prevIn = 0;
  let hpOut = 0;
  let midLp = 0;

  const frameRms: number[] = new Array(frameCount);
  const frameBass: number[] = new Array(frameCount);
  const frameMid: number[] = new Array(frameCount);
  const frameCrest: number[] = new Array(frameCount);

  for (let f = 0; f < frameCount; f++) {
    const start = f * samplesPerFrame;
    const end = Math.min(totalSamples, start + samplesPerFrame);
    let sumSq = 0;
    let bassSumSq = 0;
    let midSumSq = 0;
    let peak = 0;
    let count = 0;

    for (let i = start; i < end; i += stride) {
      const s = right ? (left[i] + right[i]) * 0.5 : left[i];
      const absS = Math.abs(s);
      if (absS > peak) peak = absS;
      sumSq += s * s;

      lp1 += alphaBass * (s - lp1);
      lp2 += alphaBass * (lp1 - lp2);
      bassSumSq += lp2 * lp2;

      hpOut = alphaHp * (hpOut + s - prevIn);
      prevIn = s;
      midLp += alphaLpMid * (hpOut - midLp);
      midSumSq += midLp * midLp;

      count++;
    }

    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    const bass = count > 0 ? Math.sqrt(bassSumSq / count) : 0;
    const mid = count > 0 ? Math.sqrt(midSumSq / count) : 0;
    frameRms[f] = rms;
    frameBass[f] = bass;
    frameMid[f] = mid;
    frameCrest[f] = rms > 0.002 ? Math.min(12, peak / rms) : 0;
  }

  const sortedRms = [...frameRms].sort((a, b) => a - b);
  const p95Rms = Math.max(0.001, percentile(sortedRms, 0.95));
  const silenceThreshold = p95Rms * 0.12;

  const activeRms: number[] = [];
  const activeBassRatios: number[] = [];
  const activeMidRatios: number[] = [];
  const activeCrests: number[] = [];

  for (let f = 0; f < frameCount; f++) {
    if (frameRms[f] >= silenceThreshold) {
      activeRms.push(frameRms[f]);
      const denom = Math.max(0.0001, frameRms[f]);
      activeBassRatios.push(clamp(frameBass[f] / denom, 0, 1));
      activeMidRatios.push(clamp(frameMid[f] / denom, 0, 1));
      activeCrests.push(frameCrest[f]);
    }
  }

  const sortedActiveRms = [...activeRms].sort((a, b) => a - b);
  const bodyRms =
    sortedActiveRms.length > 0
      ? percentile(sortedActiveRms, 0.75) * 0.65 + percentile(sortedActiveRms, 0.5) * 0.35
      : 0.05;
  const rmsDb = Number((20 * Math.log10(Math.max(1e-5, bodyRms))).toFixed(1));

  const meanBassRatio =
    activeBassRatios.length > 0
      ? activeBassRatios.reduce((acc, v) => acc + v, 0) / activeBassRatios.length
      : 0.35;

  const meanVocalRatio =
    activeMidRatios.length > 0
      ? activeMidRatios.reduce((acc, v) => acc + v, 0) / activeMidRatios.length
      : 0.4;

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
  const punchFactor = clamp(1 - Math.abs(meanCrest - 4.2) / 5.5, 0, 1);
  const dynamics = Number(
    clamp(spreadNorm * 0.45 + clamp(avgBassFlux * 3.5, 0, 1) * 0.35 + punchFactor * 0.2, 0, 1).toFixed(2)
  );

  const rmsNorm = clamp((rmsDb + 24) / 16, 0, 1);
  const bassNorm = clamp((meanBassRatio - 0.18) / 0.48, 0, 1);
  const composite = rmsNorm * 0.52 + bassNorm * 0.3 + dynamics * 0.18;

  let energy = 3;
  if (composite < 0.24) energy = 1;
  else if (composite < 0.42) energy = 2;
  else if (composite < 0.6) energy = 3;
  else if (composite < 0.78) energy = 4;
  else energy = 5;

  const detectedBpm = opts?.detectBpm !== false && bpm <= 0 ? detectBpmFromBuffer(buffer) : bpm;
  const effectiveBpm = bpm > 0 ? bpm : detectedBpm;
  const detectedOpenKey = opts?.detectKey !== false ? detectKeyFromBuffer(buffer) : null;

  const suggestedCues = detectStructuralCues(frameRms, frameBass, frameSec, durationSec, effectiveBpm);

  return {
    energy,
    rmsDb,
    bassRatio: Number(meanBassRatio.toFixed(2)),
    dynamics,
    vocalRatio: Number(meanVocalRatio.toFixed(2)),
    detectedBpm,
    detectedOpenKey,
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

  const raw = frameRms.map((r, i) => r * 0.65 + frameBass[i] * 0.35);
  const sorted = [...raw].sort((a, b) => a - b);
  const refHigh = Math.max(0.001, percentile(sorted, 0.92));
  const norm = raw.map((v) => clamp(v / refHigh, 0, 1.2));

  const windowAvg = (startIdx: number, endIdx: number): number => {
    const s = clamp(startIdx, 0, n - 1);
    const e = clamp(endIdx, s + 1, n);
    let sum = 0;
    for (let i = s; i < e; i++) sum += norm[i];
    return sum / (e - s);
  };

  let introIdx = 0;
  for (let i = 0; i < Math.floor(n * 0.25); i++) {
    if (norm[i] >= 0.14) {
      introIdx = i;
      break;
    }
  }
  const introSec = snapToPhrase(introIdx * frameSec, bpm, durationSec);

  const dropStart = Math.max(introIdx + 8, Math.floor(n * 0.12));
  const dropEnd = Math.min(n - 16, Math.floor(n * 0.62));
  let bestDropIdx = Math.floor(n * 0.25);
  let bestDropScore = -Infinity;

  for (let i = dropStart; i < dropEnd; i++) {
    const prevAvg = windowAvg(i - 12, i);
    const nextAvg = windowAvg(i, i + 16);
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

  const breakStart = Math.min(n - 12, bestDropIdx + Math.round(16 / frameSec));
  const breakEnd = Math.min(n - 8, Math.floor(n * 0.82));
  let bestBreakIdx = -1;
  let lowestValley = Infinity;

  for (let i = breakStart; i < breakEnd; i++) {
    const avg = windowAvg(i, i + 12);
    if (avg < lowestValley) {
      lowestValley = avg;
      bestBreakIdx = i;
    }
  }
  const breakSec =
    bestBreakIdx >= 0
      ? snapToPhrase(bestBreakIdx * frameSec, bpm, durationSec)
      : snapToPhrase(durationSec * 0.58, bpm, durationSec);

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

const PSY_META_RE = /\b(psy|psytrance|full[\s-]?on|dark[\s-]?prog|zenon|zenonesque|prog(?:ressive)?[\s-]?psy|goa|forest|hi[\s-]?tech|twilight)\b/i;
const VOCAL_META_RE = /\b(vocal|feat\.?|ft\.?|acapella|vox|lyrics|singing)\b/i;

export interface AutoVibeContext {
  referenceBpm?: number;
  analysis?: Pick<AudioAnalysisSummary, 'rmsDb' | 'bassRatio' | 'dynamics' | 'vocalRatio'>;
}

/**
 * Auto-suggests DJ function/vibe tags ('Warm-up', 'Groove', 'Vocal', 'Peak/Drop', 'Reset')
 * using Energy (E1–E5) + relative BPM + Web Audio analysis with automatic Psytrance calibration
 * (Zenonesque / Prog / Darkprog / Full On).
 */
export function suggestAutoVibeTags(
  track: Pick<Track, 'title' | 'artist' | 'genre' | 'label' | 'comment' | 'bpm' | 'energy'>,
  ctx: AutoVibeContext = {}
): VibeTag[] {
  const energy = clamp(Math.round(track.energy || 3), 1, 5);
  const bpm = track.bpm || 0;
  const refBpm = ctx.referenceBpm && ctx.referenceBpm > 0 ? ctx.referenceBpm : bpm || 128;
  const bpmDelta = bpm > 0 ? bpm - refBpm : 0;

  const metaHay = `${track.title} ${track.genre} ${track.label} ${track.comment}`;
  const isPsyContext =
    PSY_META_RE.test(metaHay) ||
    (bpm >= 132 && bpm <= 154) ||
    (refBpm >= 133 && refBpm <= 150);

  const dynamics = ctx.analysis?.dynamics ?? 0.42;
  const bassRatio = ctx.analysis?.bassRatio ?? 0.42;
  const vocalRatio = ctx.analysis?.vocalRatio ?? 0.38;

  const tags: VibeTag[] = [];

  if (isPsyContext) {
    const isFullOnHint = /\b(full[\s-]?on|hi[\s-]?tech|twilight|night)\b/i.test(metaHay) || bpm >= 142;
    const isZenonOrProgHint = /\b(zenon|zenonesque|prog|progressive)\b/i.test(metaHay) || (bpm > 0 && bpm <= 137);
    const isDarkprogHint = /\b(dark[\s-]?prog|darkprog)\b/i.test(metaHay);

    if (energy >= 5 || (energy === 4 && (isFullOnHint || bpmDelta >= 2 || dynamics >= 0.44))) {
      tags.push('Peak/Drop');
    } else if (energy <= 2 || (isZenonOrProgHint && energy <= 2 && bpmDelta <= -1)) {
      tags.push('Warm-up');
    } else if (
      (energy === 3 && dynamics >= 0.56) ||
      (isDarkprogHint && dynamics >= 0.52 && energy <= 3) ||
      (bpmDelta <= -3 && energy === 3 && dynamics >= 0.46)
    ) {
      tags.push('Reset');
    } else if (isDarkprogHint || isZenonOrProgHint || (energy === 3 && bassRatio >= 0.32) || energy === 4) {
      tags.push('Groove');
    } else {
      tags.push('Groove');
    }
  } else {
    // General relative-to-set calibration
    if (energy >= 5 || (energy === 4 && (bpmDelta >= 1.5 || dynamics >= 0.45))) {
      tags.push('Peak/Drop');
    } else if (energy <= 2 || (bpmDelta <= -4 && energy <= 3)) {
      tags.push('Warm-up');
    } else if (energy === 3 && dynamics >= 0.56) {
      tags.push('Reset');
    } else {
      tags.push('Groove');
    }
  }

  // Secondary tag: Vocal detection (metadata OR strong mid-band prominence in Web Audio)
  if (VOCAL_META_RE.test(metaHay) || (vocalRatio >= 0.62 && bassRatio <= 0.5)) {
    if (!tags.includes('Vocal')) tags.push('Vocal');
  }

  return tags.slice(0, 2);
}

/**
 * Decodes an audio file once to extract waveform peaks + real Energy (E1–E5) + structural Hot Cues
 * + fallback BPM & Key detection via Web Audio.
 * Results are cached locally in localStorage by file signature (name + size + lastModified).
 */
export async function decodeAndAnalyzeAudioFile(
  file: File,
  bpm = 0,
  options?: {
    barCount?: number;
    forceReanalyze?: boolean;
    needsBpm?: boolean;
    needsKey?: boolean;
  }
): Promise<DecodedAudioAnalysis> {
  const barCount = options?.barCount ?? 130;
  const ctx = ensureAnalyzerCtx();
  if (!ctx) {
    const fallback: CachedAudioAnalysis = {
      energy: 3,
      rmsDb: -14,
      bassRatio: 0.35,
      dynamics: 0.5,
      vocalRatio: 0.4,
      detectedBpm: bpm,
      detectedOpenKey: null,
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
        vocalRatio: fallback.vocalRatio,
        detectedBpm: fallback.detectedBpm,
        detectedOpenKey: fallback.detectedOpenKey,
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
        vocalRatio: cached.vocalRatio,
        detectedBpm: cached.detectedBpm,
        detectedOpenKey: cached.detectedOpenKey,
        analyzedAt: cached.analyzedAt,
        fromCache: true,
      },
    };
  }

  const analysis = analyzeAudioBuffer(decoded, bpm, {
    detectBpm: options?.needsBpm ?? bpm <= 0,
    detectKey: options?.needsKey ?? true,
  });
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
      vocalRatio: analysis.vocalRatio,
      detectedBpm: analysis.detectedBpm,
      detectedOpenKey: analysis.detectedOpenKey,
      analyzedAt: analysis.analyzedAt,
      fromCache: false,
    },
  };
}
