import { describe, expect, it } from 'vitest';
import {
  analyzeAudioBuffer,
  detectBeatPhaseOffsetSec,
  detectFirstKickSec,
  detectKeyFromBuffer,
  extractKickOnsetEnvelope,
  hasManualHotCues,
  mergeAutoMixCues,
  snapToPhrase,
} from './audioAnalyzer';
import type { CuePoint } from '../types';

/**
 * Creates a minimal AudioBuffer-compatible object backed by a Float32Array
 * for deterministic DSP testing in Node/jsdom.
 */
function makeMockAudioBuffer(samples: Float32Array, sampleRate = 22050): AudioBuffer {
  return {
    sampleRate,
    length: samples.length,
    duration: samples.length / sampleRate,
    numberOfChannels: 1,
    getChannelData: () => samples,
    copyFromChannel: () => {},
    copyToChannel: () => {},
  } as unknown as AudioBuffer;
}

/**
 * Adds a synthesized Psytrance kick (pitch-swept sine + transient click) at `startSec`.
 */
function addPsyKick(
  samples: Float32Array,
  sr: number,
  startSec: number,
  amplitude: number,
  opts?: { startFreq?: number; endFreq?: number; decaySec?: number }
) {
  const startFreq = opts?.startFreq ?? 180;
  const endFreq = opts?.endFreq ?? 52;
  const decaySec = opts?.decaySec ?? 0.095;
  const len = Math.floor(sr * (decaySec * 2.2));
  const baseIdx = Math.floor(startSec * sr);
  let phase = 0;

  for (let i = 0; i < len; i++) {
    const idx = baseIdx + i;
    if (idx < 0 || idx >= samples.length) continue;
    const t = i / sr;
    const freq = endFreq + (startFreq - endFreq) * Math.exp(-t / 0.018);
    phase += (2 * Math.PI * freq) / sr;
    const env = Math.exp(-t / decaySec);
    samples[idx] += Math.sin(phase) * amplitude * env;
  }
}

/**
 * Adds 3 off-beat 16th-note rolling bass notes (K-b-b-b) for a single beat starting at `beatStartSec`.
 */
function addRollingBassBeat(
  samples: Float32Array,
  sr: number,
  beatStartSec: number,
  beatSec: number,
  amplitude: number,
  bassFreq = 58
) {
  const sixteenth = beatSec / 4;
  for (let slot = 1; slot <= 3; slot++) {
    const noteStart = beatStartSec + slot * sixteenth;
    const noteLen = Math.floor(sr * sixteenth * 0.85);
    const baseIdx = Math.floor(noteStart * sr);
    for (let i = 0; i < noteLen; i++) {
      const idx = baseIdx + i;
      if (idx < 0 || idx >= samples.length) continue;
      const t = i / sr;
      const env = Math.min(1, t / 0.004) * Math.exp(-t / (sixteenth * 0.65));
      // Fundamental + 2nd/3rd harmonics for authentic saw-like Psytrance rolling bass
      const s =
        Math.sin(2 * Math.PI * bassFreq * t) * 0.65 +
        Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.25 +
        Math.sin(2 * Math.PI * bassFreq * 3 * t) * 0.1;
      samples[idx] += s * amplitude * env;
    }
  }
}

/**
 * Builds a realistic synthetic Full-On Psytrance track (142 BPM, ~300 s):
 * - Non-zero beat offset (0.215 s)
 * - 8 bars ambient pad intro (plus 1 isolated FX boom at 3.0 s)
 * - 16 bars quiet/filtered kick-only intro (amp 0.22, NO rolling bassline)
 * - 8 bars breakdown / riser (no kick)
 * - 128 bars full drop (kick amp 0.90 + rolling 16th bass amp 0.68)
 * - 16 bars outro fade (no kick/bass)
 */
function synthesizeFullOnTrack(opts?: {
  bpm?: number;
  offsetSec?: number;
  introKickAmp?: number;
  introKickEndFreq?: number;
  introKickStartFreq?: number;
}) {
  const sr = 22050;
  const bpm = opts?.bpm ?? 142;
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;
  const offsetSec = opts?.offsetSec ?? 0.215;

  const ambientBars = 8;
  const introKickBars = 16;
  const breakBars = 8;
  const dropBars = 128;
  const outroBars = 16;
  const totalBars = ambientBars + introKickBars + breakBars + dropBars + outroBars;
  const durationSec = offsetSec + totalBars * barSec + 2;
  const samples = new Float32Array(Math.ceil(durationSec * sr));

  // Soft continuous atmospheric pad across intro + breakdown + outro
  for (let i = 0; i < samples.length; i++) {
    const t = i / sr;
    const padAmp = 0.035;
    samples[i] = (Math.sin(2 * Math.PI * 440 * t) * 0.6 + Math.sin(2 * Math.PI * 660 * t) * 0.4) * padAmp;
  }

  // Single isolated FX sub impact during ambient intro (must NOT trigger Cue 1)
  addPsyKick(samples, sr, offsetSec + 7 * beatSec, 0.45, { startFreq: 120, endFreq: 48, decaySec: 0.18 });

  const firstKickSec = offsetSec + ambientBars * barSec;
  const breakStartSec = firstKickSec + introKickBars * barSec;
  const dropStartSec = breakStartSec + breakBars * barSec;
  const outroStartSec = dropStartSec + dropBars * barSec;

  // Quiet / optionally hi-passed kick-only intro (16 bars)
  const introBeats = introKickBars * 4;
  for (let b = 0; b < introBeats; b++) {
    addPsyKick(samples, sr, firstKickSec + b * beatSec, opts?.introKickAmp ?? 0.22, {
      startFreq: opts?.introKickStartFreq ?? 190,
      endFreq: opts?.introKickEndFreq ?? 68,
      decaySec: 0.075,
    });
  }

  // Full-On Drop: heavy kick + continuous 16th-note rolling bassline + mid lead
  const dropBeats = dropBars * 4;
  for (let b = 0; b < dropBeats; b++) {
    const tBeat = dropStartSec + b * beatSec;
    addPsyKick(samples, sr, tBeat, 0.9, { startFreq: 195, endFreq: 50, decaySec: 0.095 });
    addRollingBassBeat(samples, sr, tBeat, beatSec, 0.68, 55);
  }

  // Soft limiter to stay in [-1, 1]
  for (let i = 0; i < samples.length; i++) {
    if (samples[i] > 0.98) samples[i] = 0.98;
    else if (samples[i] < -0.98) samples[i] = -0.98;
  }

  return {
    buffer: makeMockAudioBuffer(samples, sr),
    bpm,
    beatSec,
    barSec,
    offsetSec,
    firstKickSec,
    dropStartSec,
    outroStartSec,
  };
}

describe('audioAnalyzer — Psytrance / Full-On Beatgrid & Structural Hot Cues', () => {
  it('computes non-zero firstBeatOffsetSec even when BPM is already known from tags', () => {
    const track = synthesizeFullOnTrack({ bpm: 142, offsetSec: 0.215 });

    // Passing bpm=142 directly (simulating tags/NML where web-audio-beat-detector is skipped)
    const analysis = analyzeAudioBuffer(track.buffer, track.bpm, {
      detectBpm: false,
      detectKey: false,
    });

    expect(analysis.firstBeatOffsetSec).toBeDefined();
    expect(Math.abs((analysis.firstBeatOffsetSec ?? 0) - track.offsetSec)).toBeLessThan(0.025);
  });

  it('detects quiet Full-On intro 1st kick instead of jumping to the Drop, and aligns all 4 Hot Cues to the bar grid', () => {
    const track = synthesizeFullOnTrack({ bpm: 142, offsetSec: 0.215, introKickAmp: 0.22 });

    const analysis = analyzeAudioBuffer(track.buffer, track.bpm, {
      detectBpm: false,
      detectKey: false,
    });

    const cues = analysis.suggestedCues;
    expect(cues).toHaveLength(4);

    const mixIn = cues.find((c) => c.name === 'Mix-In (1º Kick)');
    const drop = cues.find((c) => c.name === 'Drop');
    const mixOut = cues.find((c) => c.name === 'Mix-Out (Play Próx.)');
    const fimMix = cues.find((c) => c.name === 'Fim Mix (Limite)');

    expect(mixIn).toBeDefined();
    expect(drop).toBeDefined();
    expect(mixOut).toBeDefined();
    expect(fimMix).toBeDefined();

    const mixInSec = mixIn!.startMs / 1000;
    const dropSec = drop!.startMs / 1000;
    const mixOutSec = mixOut!.startMs / 1000;
    const fimMixSec = fimMix!.startMs / 1000;

    // Cue 1 must hit the 1st intro kick (~13.736 s), NOT skip to the Drop (~54.3 s)
    expect(Math.abs(mixInSec - track.firstKickSec)).toBeLessThan(0.15);

    // Cue 2 (Drop) must land at the Drop entry (~54.3 s) within 1 bar
    expect(Math.abs(dropSec - track.dropStartSec)).toBeLessThan(track.barSec * 1.1);

    // Cue 4 (Fim Mix) must land near the outro boundary (~270.6 s) within 2.5 bars
    expect(Math.abs(fimMixSec - track.outroStartSec)).toBeLessThan(track.barSec * 2.5);

    // Cue 3 (Mix-Out) must sit ~32 bars before Fim Mix
    expect(Math.abs((fimMixSec - mixOutSec) - track.barSec * 32)).toBeLessThan(track.barSec * 1.1);

    // Every downstream cue must stay locked to integer bar offsets from Mix-In
    for (const sec of [dropSec, mixOutSec, fimMixSec]) {
      const barsFromMixIn = (sec - mixInSec) / track.barSec;
      expect(Math.abs(barsFromMixIn - Math.round(barsFromMixIn))).toBeLessThan(0.05);
    }
  });

  it('detects hi-passed / filtered Full-On intro kicks (140–210 Hz punch without deep 50 Hz sub)', () => {
    const track = synthesizeFullOnTrack({
      bpm: 144,
      offsetSec: 0.14,
      introKickAmp: 0.2,
      introKickStartFreq: 220,
      introKickEndFreq: 135,
    });

    const env = extractKickOnsetEnvelope(track.buffer, 0.01);
    const phase = detectBeatPhaseOffsetSec(env.kickFlux, env.hopSec, track.bpm, track.buffer.duration);
    expect(Math.abs(phase.offsetSec - track.offsetSec)).toBeLessThan(0.025);

    const firstKick = detectFirstKickSec(
      env.kickEnv,
      env.kickFlux,
      env.hopSec,
      track.bpm,
      phase.offsetSec,
      track.buffer.duration
    );
    expect(firstKick).not.toBeNull();
    expect(Math.abs((firstKick ?? 0) - track.firstKickSec)).toBeLessThan(0.15);
  });

  it('detects immediate beat-0 kick when track opens straight on the kick', () => {
    const sr = 22050;
    const bpm = 140;
    const beatSec = 60 / bpm;
    const offsetSec = 0.08;
    const durationSec = 120;
    const samples = new Float32Array(Math.ceil(durationSec * sr));

    const totalBeats = Math.floor((durationSec - 10) / beatSec);
    for (let b = 0; b < totalBeats; b++) {
      const t = offsetSec + b * beatSec;
      const isDrop = b >= 64;
      addPsyKick(samples, sr, t, isDrop ? 0.85 : 0.35);
      if (isDrop) addRollingBassBeat(samples, sr, t, beatSec, 0.65);
    }

    const buffer = makeMockAudioBuffer(samples, sr);
    const analysis = analyzeAudioBuffer(buffer, bpm, { detectBpm: false, detectKey: false });
    const mixIn = analysis.suggestedCues.find((c) => c.name === 'Mix-In (1º Kick)');
    expect(mixIn).toBeDefined();
    expect(Math.abs(mixIn!.startMs / 1000 - offsetSec)).toBeLessThan(0.1);
  });

  it('preserves exact bar phase in snapToPhrase even when anchor is past 4 bars', () => {
    const bpm = 142;
    const barSec = (60 / bpm) * 4;
    const anchorSec = 0.215 + 8 * barSec; // ~13.736 s (> 4 bars)
    const targetSec = anchorSec + 24 * barSec + 0.18; // slightly off bar 32
    const snapped = snapToPhrase(targetSec, bpm, 300, anchorSec);
    expect(snapped).toBeCloseTo(anchorSec + 24 * barSec, 3);
  });

  it('preserves Traktor AutoGrid markers while upgrading auto-generated cues', () => {
    const gridCue: CuePoint = {
      name: 'AutoGrid',
      startMs: 215,
      typeLabel: 'Grid',
      hotcue: null,
      beat: 0,
      bar: 1,
    };
    const oldAuto: CuePoint = {
      name: 'Mix-In (1º Kick)',
      startMs: 54000,
      typeLabel: 'Cue',
      hotcue: 1,
      beat: 128,
      bar: 33,
      autoGenerated: true,
    };
    const newAuto: CuePoint = {
      name: 'Mix-In (1º Kick)',
      startMs: 13736,
      typeLabel: 'Cue',
      hotcue: 1,
      beat: 32,
      bar: 9,
      autoGenerated: true,
    };

    expect(hasManualHotCues([gridCue, oldAuto])).toBe(false);
    const merged = mergeAutoMixCues([gridCue, { ...gridCue, startMs: 215.5 }, oldAuto], [newAuto]);
    expect(merged).toHaveLength(2);
    expect(merged[0].name).toBe('AutoGrid');
    expect(merged[0].hotcue).toBeNull();
    expect(merged[1].startMs).toBe(13736);
    expect(merged[1].hotcue).toBe(1);
  });

  it('anchors bar-level cues to an existing Traktor AutoGrid even when the first kick starts on beat 2 of the bar', () => {
    const track = synthesizeFullOnTrack({ bpm: 145, offsetSec: 0.145, introKickAmp: 0.25 });
    const beatSec = 60 / track.bpm;
    const barSec = beatSec * 4;
    // Simulate Traktor AutoGrid placed 1 beat earlier than the first intro kick (so Mix-In is on beat 2 of the bar)
    const traktorGridSec = Math.max(0, track.firstKickSec - beatSec);

    const analysis = analyzeAudioBuffer(track.buffer, track.bpm, {
      detectBpm: false,
      detectKey: false,
      gridAnchorSec: traktorGridSec,
    });

    const drop = analysis.suggestedCues.find((c) => c.name === 'Drop');
    const mixOut = analysis.suggestedCues.find((c) => c.name === 'Mix-Out (Play Próx.)');
    const fimMix = analysis.suggestedCues.find((c) => c.name === 'Fim Mix (Limite)');
    expect(drop).toBeDefined();
    expect(mixOut).toBeDefined();
    expect(fimMix).toBeDefined();

    // All phrase cues must align to integer bars relative to Traktor's AutoGrid
    for (const cue of [drop!, mixOut!, fimMix!]) {
      const barsFromGrid = (cue.startMs / 1000 - traktorGridSec) / barSec;
      expect(Math.abs(barsFromGrid - Math.round(barsFromGrid))).toBeLessThan(0.05);
    }
  });

  it('backtracks into heavily hi-passed (380–650 Hz) intro kicks via the secondary mid-punch band', () => {
    const track = synthesizeFullOnTrack({
      bpm: 142,
      offsetSec: 0.18,
      introKickAmp: 0.22,
      introKickStartFreq: 650,
      introKickEndFreq: 380,
    });

    const env = extractKickOnsetEnvelope(track.buffer, 0.01);
    const phase = detectBeatPhaseOffsetSec(env.kickFlux, env.hopSec, track.bpm, track.buffer.duration);
    expect(Math.abs(phase.offsetSec - track.offsetSec)).toBeLessThan(0.025);

    const firstKick = detectFirstKickSec(
      env.kickEnv,
      env.kickFlux,
      env.hopSec,
      track.bpm,
      phase.offsetSec,
      track.buffer.duration,
      env.highKickEnv && env.highKickFlux
        ? { env: env.highKickEnv, flux: env.highKickFlux }
        : undefined
    );
    expect(firstKick).not.toBeNull();
    expect(Math.abs((firstKick ?? 0) - track.firstKickSec)).toBeLessThan(0.15);
  });

  it('detects filtered intro kicks after a very long ambient intro without latching onto isolated FX', () => {
    const sr = 22050;
    const bpm = 140;
    const beatSec = 60 / bpm;
    const barSec = beatSec * 4;
    const offsetSec = 0.12;
    const longAmbientBars = 24; // ~41 s ambient intro
    const filteredIntroBars = 8; // 32 beats of HPF kick (340–580 Hz)
    const dropBars = 96;
    const outroBars = 16;
    const totalBars = longAmbientBars + filteredIntroBars + dropBars + outroBars;
    const durationSec = offsetSec + totalBars * barSec + 2;
    const samples = new Float32Array(Math.ceil(durationSec * sr));

    // Ambient pad
    for (let i = 0; i < samples.length; i++) {
      const t = i / sr;
      samples[i] = Math.sin(2 * Math.PI * 330 * t) * 0.03;
    }

    // Isolated FX hit early in the long intro (must NOT trigger Mix-In)
    addPsyKick(samples, sr, offsetSec + 10 * beatSec, 0.45, { startFreq: 160, endFreq: 55, decaySec: 0.15 });

    const firstKickSec = offsetSec + longAmbientBars * barSec;
    const dropStartSec = firstKickSec + filteredIntroBars * barSec;

    // 8 bars of heavily filtered intro kicks
    for (let b = 0; b < filteredIntroBars * 4; b++) {
      addPsyKick(samples, sr, firstKickSec + b * beatSec, 0.24, {
        startFreq: 580,
        endFreq: 340,
        decaySec: 0.06,
      });
    }

    // Full drop with sub kick + rolling bass
    for (let b = 0; b < dropBars * 4; b++) {
      const tBeat = dropStartSec + b * beatSec;
      addPsyKick(samples, sr, tBeat, 0.9, { startFreq: 195, endFreq: 50, decaySec: 0.095 });
      addRollingBassBeat(samples, sr, tBeat, beatSec, 0.65, 56);
    }

    const buffer = makeMockAudioBuffer(samples, sr);
    const analysis = analyzeAudioBuffer(buffer, bpm, { detectBpm: false, detectKey: false });
    const mixIn = analysis.suggestedCues.find((c) => c.name === 'Mix-In (1º Kick)');
    expect(mixIn).toBeDefined();
    expect(Math.abs(mixIn!.startMs / 1000 - firstKickSec)).toBeLessThan(0.15);
  });

  it('detects A minor (1m) cleanly with the minor tie-breaker', () => {
    const sr = 22050;
    const durationSec = 20;
    const samples = new Float32Array(durationSec * sr);
    // A minor triad: A3 (220 Hz), C4 (261.63 Hz), E4 (329.63 Hz) + A2 bass (110 Hz)
    for (let i = 0; i < samples.length; i++) {
      const t = i / sr;
      samples[i] =
        0.35 * Math.sin(2 * Math.PI * 110 * t) +
        0.25 * Math.sin(2 * Math.PI * 220 * t) +
        0.2 * Math.sin(2 * Math.PI * 261.63 * t) +
        0.2 * Math.sin(2 * Math.PI * 329.63 * t);
    }
    const key = detectKeyFromBuffer(makeMockAudioBuffer(samples, sr), 128);
    expect(key).toBe('1m');
  });

  it('falls back to first and last 24 bars (intro/outro) when the middle of the track is ambiguous', () => {
    const sr = 22050;
    const bpm = 128;
    const barSec = (60 / bpm) * 4;
    const durationSec = Math.ceil(barSec * 80); // ~150 s
    const samples = new Float32Array(durationSec * sr);
    const edgeSamples = Math.floor(barSec * 24 * sr);

    // First & last 24 bars: clear A minor triad (1m)
    const writeAmin = (start: number, end: number) => {
      for (let i = start; i < end && i < samples.length; i++) {
        const t = i / sr;
        samples[i] =
          0.35 * Math.sin(2 * Math.PI * 110 * t) +
          0.25 * Math.sin(2 * Math.PI * 220 * t) +
          0.2 * Math.sin(2 * Math.PI * 261.63 * t) +
          0.2 * Math.sin(2 * Math.PI * 329.63 * t);
      }
    };

    writeAmin(0, edgeSamples);
    writeAmin(samples.length - edgeSamples, samples.length);

    // Middle section: deterministic chromatic wash (all 12 pitch classes equal → ambiguous correlation)
    for (let i = edgeSamples; i < samples.length - edgeSamples; i++) {
      const t = i / sr;
      let acc = 0;
      for (let semi = 0; semi < 12; semi++) {
        const f = 220 * Math.pow(2, semi / 12);
        acc += Math.sin(2 * Math.PI * f * t);
      }
      samples[i] = acc * 0.04;
    }

    const key = detectKeyFromBuffer(makeMockAudioBuffer(samples, sr), bpm);
    expect(key).toBe('1m');
  });
});
