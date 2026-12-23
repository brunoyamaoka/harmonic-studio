import type { VibeTag } from '../types';

const AI_CLASSIFY_CACHE_KEY = 'harmonic_studio_ai_audio_classify_v1';
const MAX_CLASSIFY_CACHE = 200;

export type PsySubgenreCode =
  | 'full_on'
  | 'progressive_psy'
  | 'dark_prog_zenon'
  | 'night_forest_hitech'
  | 'non_psy_electronic';

export interface AudioClassificationResult {
  model: string;
  subgenre: {
    code: PsySubgenreCode | string;
    label: string;
    confidence: number;
    probabilities: Record<string, number>;
  };
  vibe: {
    primary: VibeTag;
    confidence: number;
  };
  hasVocal: {
    value: boolean;
    probability: number;
  };
  vibes: VibeTag[];
  suggestedEnergy: number | null;
  fromCache?: boolean;
  classifiedAt: number;
}

function makeFileCacheKey(file: File): string {
  return `${file.name.trim().toLowerCase()}|${file.size}|${file.lastModified}`;
}

function loadClassifyCache(): Record<string, AudioClassificationResult> {
  try {
    const raw = localStorage.getItem(AI_CLASSIFY_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AudioClassificationResult>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveClassifyCache(cache: Record<string, AudioClassificationResult>) {
  try {
    const entries = Object.entries(cache);
    if (entries.length > MAX_CLASSIFY_CACHE) {
      entries.sort((a, b) => (b[1].classifiedAt || 0) - (a[1].classifiedAt || 0));
      cache = Object.fromEntries(entries.slice(0, MAX_CLASSIFY_CACHE));
    }
    localStorage.setItem(AI_CLASSIFY_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Extracts a compact mono 16-bit PCM WAV clip (default 25 s @ 16 kHz ≈ 800 KB raw)
 * from an AudioBuffer starting at `startSec` and returns it as base64.
 * Ideal for fast, low-bandwidth upload to `/api/classify-audio` (`gemini-decision-1`).
 */
export function encodeAudioBufferClipToWavBase64(
  buffer: AudioBuffer,
  startSec: number,
  clipDurationSec = 25,
  targetSampleRate = 16000
): { base64: string; mimeType: 'audio/wav'; byteLength: number; durationSec: number } {
  const srcRate = buffer.sampleRate || 44100;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const totalSrcSamples = left.length;
  const totalDurationSec = totalSrcSamples / srcRate;

  const actualDurationSec = Math.max(1, Math.min(clipDurationSec, totalDurationSec));
  const clampedStartSec = Math.max(0, Math.min(startSec, Math.max(0, totalDurationSec - actualDurationSec)));
  const startSample = Math.floor(clampedStartSec * srcRate);
  const endSample = Math.min(totalSrcSamples, Math.floor((clampedStartSec + actualDurationSec) * srcRate));
  const srcSpan = Math.max(1, endSample - startSample);

  const outRate = Math.min(srcRate, Math.max(8000, Math.round(targetSampleRate)));
  const outSamples = Math.max(1, Math.floor((srcSpan / srcRate) * outRate));
  const ratio = srcSpan / outSamples;

  const dataByteLength = outSamples * 2; // 16-bit mono PCM
  const wavBytes = new Uint8Array(44 + dataByteLength);
  const view = new DataView(wavBytes.buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  // Standard RIFF/WAVE header (PCM 16-bit mono)
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, outRate, true);
  view.setUint32(28, outRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  // Simple box-averaged downsampling to reduce aliasing when decimated to 16 kHz
  let bytePos = 44;
  for (let i = 0; i < outSamples; i++) {
    const srcLo = startSample + Math.floor(i * ratio);
    const srcHi = Math.min(endSample, Math.max(srcLo + 1, startSample + Math.floor((i + 1) * ratio)));
    let acc = 0;
    const cnt = srcHi - srcLo;
    for (let j = srcLo; j < srcHi; j++) {
      acc += right ? (left[j] + right[j]) * 0.5 : left[j];
    }
    const sample = Math.max(-1, Math.min(1, cnt > 0 ? acc / cnt : 0));
    const int16 = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
    view.setInt16(bytePos, int16, true);
    bytePos += 2;
  }

  return {
    base64: uint8ToBase64(wavBytes),
    mimeType: 'audio/wav',
    byteLength: wavBytes.byteLength,
    durationSec: Number((outSamples / outRate).toFixed(2)),
  };
}

/**
 * Picks the most representative ~25s window for subgenre/vibe/vocal classification:
 * starts slightly into the detected Drop cue if available, otherwise at 35% of the track.
 */
export function selectClassificationWindowStartSec(
  durationSec: number,
  dropSec?: number,
  clipDurationSec = 25
): number {
  if (durationSec <= clipDurationSec) return 0;
  if (typeof dropSec === 'number' && Number.isFinite(dropSec) && dropSec > 0 && dropSec < durationSec - 10) {
    return Math.max(0, Math.min(dropSec, durationSec - clipDurationSec));
  }
  return Math.max(0, Math.min(durationSec * 0.35, durationSec - clipDurationSec));
}

let classifierAudioCtx: AudioContext | null = null;

function ensureClassifierAudioCtx(): AudioContext | null {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!classifierAudioCtx) classifierAudioCtx = new Ctor();
  return classifierAudioCtx;
}

/**
 * Decodes a local audio file, slices a ~25s active clip (16 kHz mono WAV),
 * and calls `/api/classify-audio` (`gemini-decision-1`) to get calibrated probabilities
 * for Psytrance subgenre, DJ vibe, vocal presence, and energy.
 */
export async function classifyTrackAudioWithGemini(
  file: File,
  opts?: {
    dropSec?: number;
    title?: string;
    artist?: string;
    bpm?: number;
    genre?: string;
    forceRefresh?: boolean;
  }
): Promise<AudioClassificationResult> {
  const cacheKey = makeFileCacheKey(file);
  const cache = loadClassifyCache();
  if (!opts?.forceRefresh && cache[cacheKey]) {
    return { ...cache[cacheKey], fromCache: true };
  }

  const ctx = ensureClassifierAudioCtx();
  if (!ctx) {
    throw new Error('Web Audio API indisponível neste navegador.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  const startSec = selectClassificationWindowStartSec(decoded.duration, opts?.dropSec, 25);
  const clip = encodeAudioBufferClipToWavBase64(decoded, startSec, 25, 16000);

  const response = await fetch('/api/classify-audio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64: clip.base64,
      mimeType: clip.mimeType,
      metadataHint: {
        title: opts?.title,
        artist: opts?.artist,
        bpm: opts?.bpm,
        genre: opts?.genre,
      },
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<AudioClassificationResult> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `Falha na classificação por IA (HTTP ${response.status}).`);
  }

  const result: AudioClassificationResult = {
    model: payload.model || 'gemini-decision-1',
    subgenre: payload.subgenre ?? {
      code: 'full_on',
      label: 'Full-On Psytrance',
      confidence: 0,
      probabilities: {},
    },
    vibe: payload.vibe ?? {
      primary: 'Groove',
      confidence: 0,
    },
    hasVocal: payload.hasVocal ?? {
      value: false,
      probability: 0,
    },
    vibes: Array.isArray(payload.vibes) ? payload.vibes : ['Groove'],
    suggestedEnergy: typeof payload.suggestedEnergy === 'number' ? payload.suggestedEnergy : null,
    fromCache: false,
    classifiedAt: Date.now(),
  };

  cache[cacheKey] = result;
  saveClassifyCache(cache);
  return result;
}
