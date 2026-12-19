import { OPEN_KEY_DATA } from './harmonicEngine';

let audioCtx: AudioContext | null = null;

function ensureCtx(): AudioContext | null {
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function scheduleChord(openKey: string, whenSec: number, durationSec: number, panValue: number) {
  const info = OPEN_KEY_DATA[openKey];
  const ctx = ensureCtx();
  if (!info || !ctx) return;

  const now = ctx.currentTime + whenSec;
  const intervals = info.mode === 'd' ? [-12, 0, 4, 7] : [-12, 0, 3, 7];
  let destination: AudioNode = ctx.destination;

  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = panValue;
    panner.connect(ctx.destination);
    destination = panner;
  }

  intervals.forEach((semitone, idx) => {
    const freq = 440 * Math.pow(2, (info.rootMidi + semitone - 69) / 12);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = idx === 0 ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(idx === 0 ? 420 : 1450, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + durationSec * 0.85);

    const peak = idx === 0 ? 0.12 : 0.055;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.08);
  });
}

export function playKeyTriad(openKey: string, soundEnabled: boolean): boolean {
  if (!soundEnabled || !OPEN_KEY_DATA[openKey]) return false;
  try {
    scheduleChord(openKey, 0.02, 1.45, 0);
    return true;
  } catch {
    return false;
  }
}

export function playTransitionPair(keyA: string | null, keyB: string | null, soundEnabled: boolean): boolean {
  if (!soundEnabled || !keyA || !keyB || !OPEN_KEY_DATA[keyA] || !OPEN_KEY_DATA[keyB]) return false;
  try {
    scheduleChord(keyA, 0.02, 3.2, -0.45);
    scheduleChord(keyB, 1.05, 2.4, 0.45);
    return true;
  } catch {
    return false;
  }
}

export async function decodeAudioPeaks(file: File, barCount = 120): Promise<{ durationSec: number; peaks: number[] }> {
  const ctx = ensureCtx();
  if (!ctx) {
    return { durationSec: 0, peaks: Array.from({ length: barCount }, () => 0.35) };
  }
  const arrayBuffer = await file.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  const channel = decoded.getChannelData(0);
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
    peaks.push(Math.max(0.06, Math.min(1, maxVal)));
  }

  return { durationSec: decoded.duration, peaks };
}
