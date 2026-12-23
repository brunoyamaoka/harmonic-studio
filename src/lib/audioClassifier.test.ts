import { describe, expect, it } from 'vitest';
import {
  encodeAudioBufferClipToWavBase64,
  selectClassificationWindowStartSec,
} from './audioClassifier';

function makeSineBuffer(durationSec: number, sampleRate = 44100): AudioBuffer {
  const length = Math.floor(durationSec * sampleRate);
  const data = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    data[i] = Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 0.5;
  }
  return {
    sampleRate,
    length,
    duration: durationSec,
    numberOfChannels: 1,
    getChannelData: () => data,
  } as unknown as AudioBuffer;
}

describe('audioClassifier — WAV Clip Encoder & Window Selection', () => {
  it('encodes a valid 16 kHz mono 16-bit PCM RIFF/WAVE base64 clip under 1.2 MB for 25s audio', () => {
    const buffer = makeSineBuffer(60, 44100);
    const clip = encodeAudioBufferClipToWavBase64(buffer, 20, 25, 16000);

    expect(clip.mimeType).toBe('audio/wav');
    expect(clip.durationSec).toBeCloseTo(25, 1);
    // 25s * 16000 samples/s * 2 bytes + 44 header = 800,044 bytes
    expect(clip.byteLength).toBe(44 + 25 * 16000 * 2);
    expect(clip.base64.length).toBeLessThan(1_200_000);

    // Decode header and verify RIFF/WAVE + PCM format fields
    const raw = Uint8Array.from(atob(clip.base64.slice(0, 64)), (c) => c.charCodeAt(0));
    const header = new DataView(raw.buffer);
    const magic = String.fromCharCode(raw[0], raw[1], raw[2], raw[3]);
    const format = String.fromCharCode(raw[8], raw[9], raw[10], raw[11]);
    expect(magic).toBe('RIFF');
    expect(format).toBe('WAVE');
    expect(header.getUint16(20, true)).toBe(1); // PCM
    expect(header.getUint16(22, true)).toBe(1); // mono
    expect(header.getUint32(24, true)).toBe(16000); // sampleRate
    expect(header.getUint16(34, true)).toBe(16); // bitsPerSample
  });

  it('selects Drop window when dropSec is present, else 35% of track', () => {
    expect(selectClassificationWindowStartSec(360, 64, 25)).toBe(64);
    expect(selectClassificationWindowStartSec(360, undefined, 25)).toBeCloseTo(126, 6);
    expect(selectClassificationWindowStartSec(20, 5, 25)).toBe(0);
    expect(selectClassificationWindowStartSec(100, 95, 25)).toBeCloseTo(35, 6);
  });
});
