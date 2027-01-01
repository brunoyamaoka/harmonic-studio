import type {
  AcousticState,
  CurationOptions,
  CurationResult,
  CutEntry,
  HarmonizeOptions,
  HarmonizeProposal,
  KeyFixSuggestion,
  NotationMode,
  OpenKeyInfo,
  PairRelation,
  SetScorecard,
  SetlistItem,
  Track,
  TraktorColorInfo,
  TransitionDiagnostic,
} from '../types';

export const POSITION_COLORS: Record<number, string> = {
  1: '#a855f7',
  2: '#7c3aed',
  3: '#3b82f6',
  4: '#06b6d4',
  5: '#14b8a6',
  6: '#10b981',
  7: '#65a30d',
  8: '#84cc16',
  9: '#eab308',
  10: '#f97316',
  11: '#ea580c',
  12: '#ef4444',
};

export const TRAKTOR_COLORS: Record<number, TraktorColorInfo> = {
  1: { code: 1, name: 'Vermelho', hex: '#ef4444', rbHex: '0xFF0000', tint: 'rgba(239, 68, 68, 0.09)' },
  2: { code: 2, name: 'Laranja', hex: '#f97316', rbHex: '0xFFA500', tint: 'rgba(249, 115, 22, 0.09)' },
  3: { code: 3, name: 'Amarelo', hex: '#eab308', rbHex: '0xFFFF00', tint: 'rgba(234, 179, 8, 0.09)' },
  4: { code: 4, name: 'Verde', hex: '#10b981', rbHex: '0x00FF00', tint: 'rgba(16, 185, 129, 0.09)' },
  5: { code: 5, name: 'Azul', hex: '#3b82f6', rbHex: '0x0000FF', tint: 'rgba(59, 130, 246, 0.09)' },
  6: { code: 6, name: 'Violeta', hex: '#8b5cf6', rbHex: '0x660099', tint: 'rgba(139, 92, 246, 0.09)' },
  7: { code: 7, name: 'Magenta', hex: '#ec4899', rbHex: '0xFF007F', tint: 'rgba(236, 72, 153, 0.09)' },
};

export const OPEN_KEY_DATA: Record<string, OpenKeyInfo> = {
  '1d': { code: '1d', pos: 1, mode: 'd', camelot: '8B', short: 'C', nameEn: 'Dó Maior', rootMidi: 60 },
  '2d': { code: '2d', pos: 2, mode: 'd', camelot: '9B', short: 'G', nameEn: 'Sol Maior', rootMidi: 67 },
  '3d': { code: '3d', pos: 3, mode: 'd', camelot: '10B', short: 'D', nameEn: 'Ré Maior', rootMidi: 62 },
  '4d': { code: '4d', pos: 4, mode: 'd', camelot: '11B', short: 'A', nameEn: 'Lá Maior', rootMidi: 69 },
  '5d': { code: '5d', pos: 5, mode: 'd', camelot: '12B', short: 'E', nameEn: 'Mi Maior', rootMidi: 64 },
  '6d': { code: '6d', pos: 6, mode: 'd', camelot: '1B', short: 'B', nameEn: 'Si Maior', rootMidi: 71 },
  '7d': { code: '7d', pos: 7, mode: 'd', camelot: '2B', short: 'F#', nameEn: 'Fá# Maior', rootMidi: 66 },
  '8d': { code: '8d', pos: 8, mode: 'd', camelot: '3B', short: 'Db', nameEn: 'Ré♭ Maior', rootMidi: 61 },
  '9d': { code: '9d', pos: 9, mode: 'd', camelot: '4B', short: 'Ab', nameEn: 'Lá♭ Maior', rootMidi: 68 },
  '10d': { code: '10d', pos: 10, mode: 'd', camelot: '5B', short: 'Eb', nameEn: 'Mi♭ Maior', rootMidi: 63 },
  '11d': { code: '11d', pos: 11, mode: 'd', camelot: '6B', short: 'Bb', nameEn: 'Si♭ Maior', rootMidi: 70 },
  '12d': { code: '12d', pos: 12, mode: 'd', camelot: '7B', short: 'F', nameEn: 'Fá Maior', rootMidi: 65 },
  '1m': { code: '1m', pos: 1, mode: 'm', camelot: '8A', short: 'Am', nameEn: 'Lá Menor', rootMidi: 57 },
  '2m': { code: '2m', pos: 2, mode: 'm', camelot: '9A', short: 'Em', nameEn: 'Mi Menor', rootMidi: 64 },
  '3m': { code: '3m', pos: 3, mode: 'm', camelot: '10A', short: 'Bm', nameEn: 'Si Menor', rootMidi: 59 },
  '4m': { code: '4m', pos: 4, mode: 'm', camelot: '11A', short: 'F#m', nameEn: 'Fá# Menor', rootMidi: 66 },
  '5m': { code: '5m', pos: 5, mode: 'm', camelot: '12A', short: 'C#m', nameEn: 'Dó# Menor', rootMidi: 61 },
  '6m': { code: '6m', pos: 6, mode: 'm', camelot: '1A', short: 'Abm', nameEn: 'Sol# Menor', rootMidi: 68 },
  '7m': { code: '7m', pos: 7, mode: 'm', camelot: '2A', short: 'Ebm', nameEn: 'Mi♭ Menor', rootMidi: 63 },
  '8m': { code: '8m', pos: 8, mode: 'm', camelot: '3A', short: 'Bbm', nameEn: 'Si♭ Menor', rootMidi: 70 },
  '9m': { code: '9m', pos: 9, mode: 'm', camelot: '4A', short: 'Fm', nameEn: 'Fá Menor', rootMidi: 65 },
  '10m': { code: '10m', pos: 10, mode: 'm', camelot: '5A', short: 'Cm', nameEn: 'Dó Menor', rootMidi: 60 },
  '11m': { code: '11m', pos: 11, mode: 'm', camelot: '6A', short: 'Gm', nameEn: 'Sol Menor', rootMidi: 67 },
  '12m': { code: '12m', pos: 12, mode: 'm', camelot: '7A', short: 'Dm', nameEn: 'Ré Menor', rootMidi: 62 },
};

export const TRAKTOR_KEY_ID_TO_OPEN_KEY: Record<number, string> = {
  0: '1d', 1: '8d', 2: '3d', 3: '10d', 4: '5d', 5: '12d',
  6: '7d', 7: '2d', 8: '9d', 9: '4d', 10: '11d', 11: '6d',
  12: '10m', 13: '5m', 14: '12m', 15: '7m', 16: '2m', 17: '9m',
  18: '4m', 19: '11m', 20: '6m', 21: '1m', 22: '8m', 23: '3m',
};

export const OPEN_KEY_TO_TRAKTOR_ID: Record<string, number> = Object.fromEntries(
  Object.entries(TRAKTOR_KEY_ID_TO_OPEN_KEY).map(([id, key]) => [key, Number(id)])
);

const CAMELOT_TO_OPEN_KEY: Record<string, string> = Object.fromEntries(
  Object.values(OPEN_KEY_DATA).map((d) => [d.camelot.toUpperCase(), d.code])
);

const MUSICAL_ALIASES: Record<string, string> = {
  c: '1d', cmaj: '1d', cmajor: '1d',
  g: '2d', gmaj: '2d', gmajor: '2d',
  d: '3d', dmaj: '3d', dmajor: '3d',
  a: '4d', amaj: '4d', amajor: '4d',
  e: '5d', emaj: '5d', emajor: '5d',
  b: '6d', bmaj: '6d', bmajor: '6d', cb: '6d', cbmaj: '6d',
  'f#': '7d', 'f#maj': '7d', gb: '7d', gbmaj: '7d',
  db: '8d', dbmaj: '8d', 'c#': '8d', 'c#maj': '8d',
  ab: '9d', abmaj: '9d', 'g#': '9d', 'g#maj': '9d',
  eb: '10d', ebmaj: '10d', 'd#': '10d', 'd#maj': '10d',
  bb: '11d', bbmaj: '11d', 'a#': '11d', 'a#maj': '11d',
  f: '12d', fmaj: '12d', fmajor: '12d',
  am: '1m', amin: '1m', aminor: '1m',
  em: '2m', emin: '2m', eminor: '2m',
  bm: '3m', bmin: '3m', bminor: '3m',
  'f#m': '4m', 'f#min': '4m', gbm: '4m', gbmin: '4m',
  'c#m': '5m', 'c#min': '5m', dbm: '5m', dbmin: '5m',
  'g#m': '6m', 'g#min': '6m', abm: '6m', abmin: '6m',
  'd#m': '7m', 'd#min': '7m', ebm: '7m', ebmin: '7m',
  bbm: '8m', bbmin: '8m', 'a#m': '8m', 'a#min': '8m',
  fm: '9m', fmin: '9m', fminor: '9m',
  cm: '10m', cmin: '10m', cminor: '10m',
  gm: '11m', gmin: '11m', gminor: '11m',
  dm: '12m', dmin: '12m', dminor: '12m',
};

export function wrapPos(n: number): number {
  return ((((n - 1) % 12) + 12) % 12) + 1;
}

export function normalizeKeyString(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s+/g, '');

  // Open Key format: 1m..12m, 1d..12d
  const okMatch = s.match(/^0?(1[0-2]|[1-9])([mdMD])$/);
  if (okMatch) {
    return `${Number(okMatch[1])}${okMatch[2].toLowerCase()}`;
  }

  // Camelot format: 1A..12A, 1B..12B
  const camMatch = s.match(/^0?(1[0-2]|[1-9])([aAbB])$/);
  if (camMatch) {
    const cam = `${Number(camMatch[1])}${camMatch[2].toUpperCase()}`;
    return CAMELOT_TO_OPEN_KEY[cam] ?? null;
  }

  // Standard musical notation: Am, F#m, Bb, Cmaj, etc.
  const lower = s.toLowerCase();
  if (MUSICAL_ALIASES[lower]) return MUSICAL_ALIASES[lower];

  // Try stripping trailing words like "minor"/"major"
  const cleaned = lower.replace(/minor$/, 'm').replace(/major$/, '');
  if (MUSICAL_ALIASES[cleaned]) return MUSICAL_ALIASES[cleaned];

  return null;
}

export function formatKey(openKey: string | null | undefined, notation: NotationMode): string {
  if (!openKey || !OPEN_KEY_DATA[openKey]) return '—';
  const info = OPEN_KEY_DATA[openKey];
  if (notation === 'camelot') return info.camelot;
  if (notation === 'musical') return info.short;
  return info.code;
}

export function formatKeySecondary(openKey: string | null | undefined, notation: NotationMode): string {
  if (!openKey || !OPEN_KEY_DATA[openKey]) return '';
  const info = OPEN_KEY_DATA[openKey];
  if (notation === 'openkey') return `${info.camelot} · ${info.short}`;
  if (notation === 'camelot') return `${info.code} · ${info.short}`;
  return `${info.code} · ${info.camelot}`;
}

export function getKeyColor(openKey: string | null | undefined): string {
  if (!openKey || !OPEN_KEY_DATA[openKey]) return '#475569';
  return POSITION_COLORS[OPEN_KEY_DATA[openKey].pos];
}

export function openKeyToTraktorColorCode(openKey: string | null | undefined): number {
  if (!openKey || !OPEN_KEY_DATA[openKey]) return 0;
  const pos = OPEN_KEY_DATA[openKey].pos;
  if (pos === 1) return 7; // Magenta
  if (pos === 2) return 6; // Violet
  if (pos === 3 || pos === 4) return 5; // Blue
  if (pos >= 5 && pos <= 8) return 4; // Green
  if (pos === 9) return 3; // Yellow
  if (pos === 10 || pos === 11) return 2; // Orange
  return 1; // Red (pos 12)
}

export function resolveTrackTraktorColor(track: Track): {
  code: number;
  info: TraktorColorInfo | null;
  source: 'manual' | 'scale' | 'none';
} {
  if (track.color >= 1 && track.color <= 7) {
    return { code: track.color, info: TRAKTOR_COLORS[track.color], source: 'manual' };
  }
  const autoCode = openKeyToTraktorColorCode(track.openKey);
  if (autoCode >= 1 && autoCode <= 7) {
    return { code: autoCode, info: TRAKTOR_COLORS[autoCode], source: 'scale' };
  }
  return { code: 0, info: null, source: 'none' };
}

export function transposeOpenKey(openKey: string | null | undefined, semitones: number): string | null {
  if (!openKey || !OPEN_KEY_DATA[openKey]) return null;
  const info = OPEN_KEY_DATA[openKey];
  // +1 semitone = +7 fifths on circle of fifths
  const newPos = wrapPos(info.pos + semitones * 7);
  return `${newPos}${info.mode}`;
}

export function getCompatibilityMap(openKey: string) {
  const info = OPEN_KEY_DATA[openKey] ?? OPEN_KEY_DATA['1m'];
  const p = info.pos;
  const m = info.mode;
  const otherMode: 'm' | 'd' = m === 'm' ? 'd' : 'm';

  const same = `${p}${m}`;
  const prevFourth = `${wrapPos(p - 1)}${m}`;
  const nextFifth = `${wrapPos(p + 1)}${m}`;
  const relative = `${p}${otherMode}`;

  const energyBoost = `${wrapPos(p + 2)}${m}`;
  const energyDrop = `${wrapPos(p - 2)}${m}`;
  const plusOneSemitone = `${wrapPos(p + 7)}${m}`;
  const minusOneSemitone = `${wrapPos(p - 7)}${m}`;
  const diagonalPlus = `${wrapPos(p + 1)}${otherMode}`;
  const diagonalMinus = `${wrapPos(p - 1)}${otherMode}`;
  const moodShift = `${wrapPos(m === 'm' ? p + 3 : p - 3)}${otherMode}`;

  return {
    same,
    prevFourth,
    nextFifth,
    relative,
    energyBoost,
    energyDrop,
    plusOneSemitone,
    minusOneSemitone,
    diagonalPlus,
    diagonalMinus,
    moodShift,
    green: [same, prevFourth, nextFifth, relative],
    yellow: [energyBoost, energyDrop, plusOneSemitone, minusOneSemitone, diagonalPlus, diagonalMinus, moodShift],
  };
}

export function evaluatePairRelation(keyA: string | null, keyB: string | null): PairRelation {
  if (!keyA || !keyB || !OPEN_KEY_DATA[keyA] || !OPEN_KEY_DATA[keyB]) {
    return {
      zone: 'red',
      label: 'Sem Key (Tom ausente)',
      tag: 'Sem Key',
      score: 45,
      advice: 'Defina ou analise a tonalidade (Key) das duas faixas para checar a harmonia.',
    };
  }

  const a = OPEN_KEY_DATA[keyA];
  const b = OPEN_KEY_DATA[keyB];
  const diff = ((b.pos - a.pos) % 12 + 12) % 12;
  const sameMode = a.mode === b.mode;

  if (sameMode && diff === 0) {
    return {
      zone: 'green',
      label: 'Mesma Tonalidade (Exata)',
      tag: '0 · Exata',
      score: 100,
      advice: 'Encaixe perfeito. Seguro para mixagens longas com EQ, loops e vocais sobrepostos.',
    };
  }
  if (sameMode && diff === 1) {
    return {
      zone: 'green',
      label: 'Quinta Dominante (+1)',
      tag: '+1 · Elevação',
      score: 96,
      advice: 'Subida natural de energia com 6 notas em comum. Ótima para crescer o set.',
    };
  }
  if (sameMode && diff === 11) {
    return {
      zone: 'green',
      label: 'Quarta Subdominante (-1)',
      tag: '-1 · Suave',
      score: 95,
      advice: 'Resolução harmônica profunda e envolvente. Ideal para manter o groove contínuo.',
    };
  }
  if (!sameMode && diff === 0) {
    return {
      zone: 'green',
      label: 'Relativa Maior/Menor',
      tag: 'Relativa',
      score: 94,
      advice: 'Mesmas notas com mudança de clima entre alegre (maior) e introspectivo (menor).',
    };
  }
  if (sameMode && diff === 2) {
    return {
      zone: 'yellow',
      label: 'Energy Boost (+2 · Salto de Tom)',
      tag: '+2 · Boost',
      score: 82,
      advice: 'Aumento forte de energia para pista cheia. Mixe mais rápido no breakdown ou outro percussivo.',
    };
  }
  if (sameMode && diff === 7) {
    return {
      zone: 'yellow',
      label: 'Subida de Semitom (+1 st)',
      tag: '+1 st · Tensão',
      score: 78,
      advice: 'Salto dramático de tensão (+1 semitom). Evite sobrepor melodias longas; troque na bateria.',
    };
  }
  if (!sameMode && (diff === 1 || diff === 11)) {
    return {
      zone: 'yellow',
      label: 'Mudança Diagonal de Modo',
      tag: 'Diagonal',
      score: 75,
      advice: 'Transição emocional suave. Recue um pouco os médios (Mid EQ) até a virada da frase.',
    };
  }
  if (!sameMode && ((a.mode === 'm' && diff === 3) || (a.mode === 'd' && diff === 9))) {
    return {
      zone: 'yellow',
      label: 'Tônica Paralela (Clima)',
      tag: 'Paralela',
      score: 74,
      advice: 'Mesma nota raiz, trocando de menor para maior (ou vice-versa). Funciona bem no baixo.',
    };
  }
  if (sameMode && (diff === 10 || diff === 5)) {
    return {
      zone: 'yellow',
      label: 'Descida Controlada',
      tag: diff === 10 ? '-2 · Calma' : '-1 st · Queda',
      score: 70,
      advice: 'Resfriamento perceptível de energia. Use uma transição curta de percussão ou filtro.',
    };
  }

  return {
    zone: 'red',
    label: 'Choque Harmônico (Clash)',
    tag: 'Choque',
    score: 25,
    advice: 'Notas podem brigar se as melodias tocarem juntas. Ajuste ±1 ou 2 semitons, use loop de bateria ou Stems.',
  };
}

export function energyOf(track: Track): number {
  if (track.energy >= 1 && track.energy <= 5) return Math.round(track.energy);
  if (track.stars >= 1 && track.stars <= 5) return Math.round(track.stars);

  // Estimativa inteligente de energia (E1–E5) a partir de BPM e gênero quando não há estrelas
  let est = 3.0;
  const bpm = track.bpm || 0;
  if (bpm > 0) {
    if (bpm < 105) est -= 1.2;
    else if (bpm < 118) est -= 0.7;
    else if (bpm < 123) est -= 0.25;
    else if (bpm >= 134) est += 1.2;
    else if (bpm >= 128) est += 0.65;
    else if (bpm >= 125) est += 0.25;
  }

  const meta = `${track.genre || ''} ${track.title || ''} ${track.comment || ''}`.toLowerCase();
  if (/(ambient|chill|lounge|downtempo|dub|acoustic|intro|outro)/.test(meta)) est -= 1.0;
  else if (/(deep|organic|afro|sunset|warm|melodic)/.test(meta)) est -= 0.35;
  else if (/(hard|peak|acid|rave|psy|dnb|drum & bass|drum and bass|industrial|gabber|schranz)/.test(meta)) est += 1.0;
  else if (/(techno|tech house|electro|trance|progressive|club|banger|mainstage)/.test(meta)) est += 0.45;

  return Math.max(1, Math.min(5, Math.round(est)));
}

export function calculateAcousticState(
  track: Track,
  targetBpm: number,
  keyLock: boolean,
  transposeSt = 0
): AcousticState {
  const bpm = track.bpm > 0 ? track.bpm : targetBpm;
  const deltaPct = bpm > 0 && targetBpm > 0 ? ((targetBpm - bpm) / bpm) * 100 : 0;
  const semitonesFromPitch =
    bpm > 0 && targetBpm > 0 ? Math.round(12 * Math.log2(targetBpm / bpm)) : 0;

  const pitchShiftApplied = keyLock ? 0 : semitonesFromPitch;
  const totalSemitones = pitchShiftApplied + transposeSt;
  const effectiveKey = track.openKey
    ? transposeOpenKey(track.openKey, totalSemitones)
    : null;

  const keyShifted = Boolean(track.openKey && effectiveKey && effectiveKey !== track.openKey);
  const absDelta = Math.abs(deltaPct);

  let artifactRisk = false;
  let acousticWarning: string | null = null;

  if (keyLock && absDelta > 4.0) {
    artifactRisk = true;
    acousticWarning = `Risco de artefatos no Key Lock (${deltaPct > 0 ? '+' : ''}${deltaPct.toFixed(1)}% de pitch)`;
  } else if (Math.abs(transposeSt) >= 3) {
    artifactRisk = true;
    acousticWarning = `Transposição forte (${transposeSt > 0 ? '+' : ''}${transposeSt} st) pode alterar o timbre`;
  } else if (!keyLock && semitonesFromPitch !== 0) {
    acousticWarning = `Sem Key Lock: o pitch desloca o tom em ${semitonesFromPitch > 0 ? '+' : ''}${semitonesFromPitch} st`;
  }

  return {
    deltaPct,
    semitonesFromPitch,
    totalSemitones,
    effectiveKey,
    keyShifted,
    artifactRisk,
    acousticWarning,
  };
}

function hasVocalHint(track: Track): boolean {
  const hay = `${track.title} ${track.comment} ${track.genre}`.toLowerCase();
  return /\b(vocal|feat\.?|ft\.?|acapella|remix|singer|lyrics)\b/.test(hay);
}

export function generateTransitionDiagnostics(
  itemA: SetlistItem,
  itemB: SetlistItem,
  trackA: Track,
  trackB: Track,
  targetBpm: number,
  keyLock: boolean,
  setupProfile: 'traktor' | 'rekordbox' | 'cdj' = 'traktor'
): TransitionDiagnostic {
  const acA = calculateAcousticState(trackA, targetBpm, keyLock, itemA.transpose || 0);
  const acB = calculateAcousticState(trackB, targetBpm, keyLock, itemB.transpose || 0);
  const rel = evaluatePairRelation(acA.effectiveKey, acB.effectiveKey);

  const bpmDiff =
    trackA.bpm > 0 && trackB.bpm > 0 ? Math.abs(trackB.bpm - trackA.bpm) : 0;
  const bpmJumpWarn = bpmDiff > 6;
  const vocalClash = hasVocalHint(trackA) && hasVocalHint(trackB);

  let phaseAdvice = 'Troque o grave (Low EQ) de forma limpa na virada de 16 compassos.';
  if (rel.zone === 'green') {
    phaseAdvice = 'Harmonia alinhada — aplique filtro passa-alta na Faixa A e entre com o grave da Faixa B na virada da frase.';
  } else if (rel.zone === 'yellow') {
    phaseAdvice = 'Mantenha a transição entre 8 e 16 compassos e recue um pouco os médios (Mid) da Faixa A.';
  } else {
    phaseAdvice =
      setupProfile === 'cdj'
        ? 'Evite sobrepor melodias no CDJ — use loop de 4 ou 8 batidas no Outro/Intro só com percussão ou corte limpo no Drop.'
        : 'Evite sobrepor melodias — faça a mixagem apenas no loop de bateria (Outro/Intro) ou corte seco no Drop.';
  }

  const formatCueRef = (c: Track['cues'][number]) => {
    if ((setupProfile === 'rekordbox' || setupProfile === 'cdj') && c.hotcue && c.hotcue >= 1 && c.hotcue <= 8) {
      const letter = String.fromCharCode(64 + c.hotcue);
      return `Hot Cue ${letter} "${c.name}" (Compasso ${c.bar})`;
    }
    return `"${c.name}" (Compasso ${c.bar})`;
  };

  let stemCueTip: string | null = null;
  if (setupProfile !== 'cdj' && (trackA.isStem || trackB.isStem)) {
    stemCueTip =
      setupProfile === 'rekordbox'
        ? 'Track Separation (DDJ/rekordbox): silencie Vocal/Inst do deck de saída e misture só Drums + Bass.'
        : 'Stems disponíveis: silencie Vocais/Melodia do deck de saída e misture só Bateria + Baixo sem choque.';
  } else if (trackA.cues.length > 0 && trackB.cues.length > 0) {
    const outCue = trackA.cues[trackA.cues.length - 1];
    const inCue = trackB.cues[0];
    stemCueTip = `Alinhamento de Cues: dispare ${formatCueRef(inCue)} junto com ${formatCueRef(outCue)}.`;
  }

  let fix: KeyFixSuggestion | null = null;
  if (setupProfile !== 'cdj' && rel.zone !== 'green' && acA.effectiveKey && trackB.openKey) {
    const candidates = [1, -1, 2, -2];
    let best: KeyFixSuggestion | null = null;
    for (const st of candidates) {
      const nextTranspose = (itemB.transpose || 0) + st;
      if (Math.abs(nextTranspose) > 4) continue;
      const testAc = calculateAcousticState(trackB, targetBpm, keyLock, nextTranspose);
      if (!testAc.effectiveKey) continue;
      const testRel = evaluatePairRelation(acA.effectiveKey, testAc.effectiveKey);
      if (testRel.score > rel.score && (!best || testRel.score > best.rel.score)) {
        best = { st: nextTranspose, newKey: testAc.effectiveKey, rel: testRel };
      }
    }
    if (best && best.rel.zone === 'green') {
      fix = best;
    } else if (best && rel.zone === 'red' && best.rel.zone === 'yellow') {
      fix = best;
    }
  }

  return {
    rel,
    acA,
    acB,
    bpmDiff,
    bpmJumpWarn,
    vocalClash,
    phaseAdvice,
    stemCueTip,
    fix,
  };
}

export function computeSetScorecard(
  setlist: SetlistItem[],
  trackMap: Map<string, Track>,
  targetBpm: number,
  keyLock: boolean
): SetScorecard {
  const validPairs = setlist
    .map((item) => ({ item, track: trackMap.get(item.trackId) }))
    .filter((p): p is { item: SetlistItem; track: Track } => Boolean(p.track));

  const totalTracks = validPairs.length;
  let totalDurationSec = 0;
  let bpmSum = 0;
  let bpmCount = 0;
  let minBpm = Infinity;
  let maxBpm = 0;
  let testedCount = 0;
  const energyArc: number[] = [];

  for (const { item, track } of validPairs) {
    totalDurationSec += track.playtime || 240;
    if (track.bpm > 0) {
      bpmSum += track.bpm;
      bpmCount++;
      if (track.bpm < minBpm) minBpm = track.bpm;
      if (track.bpm > maxBpm) maxBpm = track.bpm;
    }
    if (item.tested) testedCount++;
    energyArc.push(energyOf(track));
  }

  let greenCount = 0;
  let yellowCount = 0;
  let redCount = 0;
  let scoreSum = 0;
  const transitions = Math.max(0, validPairs.length - 1);

  for (let i = 0; i < transitions; i++) {
    const diag = generateTransitionDiagnostics(
      validPairs[i].item,
      validPairs[i + 1].item,
      validPairs[i].track,
      validPairs[i + 1].track,
      targetBpm,
      keyLock
    );
    scoreSum += diag.rel.score;
    if (diag.rel.zone === 'green') greenCount++;
    else if (diag.rel.zone === 'yellow') yellowCount++;
    else redCount++;
  }

  return {
    totalTracks,
    totalDurationSec,
    avgBpm: bpmCount > 0 ? Math.round((bpmSum / bpmCount) * 10) / 10 : 0,
    minBpm: minBpm === Infinity ? 0 : Math.round(minBpm * 10) / 10,
    maxBpm: Math.round(maxBpm * 10) / 10,
    fluency: transitions > 0 ? Math.round(scoreSum / transitions) : totalTracks > 0 ? 100 : 0,
    greenCount,
    yellowCount,
    redCount,
    testedCount,
    energyArc,
  };
}

export function targetEnergyAt(index: number, total: number, curve: HarmonizeOptions['energyCurve']): number | null {
  if (curve === 'keep' || total <= 1) return null;
  const t = index / (total - 1);
  if (curve === 'asc') return 1.5 + t * 3.5;
  if (curve === 'desc') return 5.0 - t * 3.5;
  if (curve === 'warmup') return 2.0 + t * 1.2; // Suave e controlado (E2 -> E3.2)
  if (curve === 'plateau') {
    // Sobe rápido até ~25% e sustenta energia alta (E4.5-E5.0)
    if (t <= 0.25) return 2.5 + (t / 0.25) * 2.2;
    return 4.7 - Math.max(0, t - 0.85) * 2.0;
  }
  if (curve === 'wave') {
    // Ondas: alterna picos e respiros ao longo do set
    return 3.3 + Math.sin(t * Math.PI * 3) * 1.3;
  }
  if (curve === 'double_peak') {
    // Dois clímax (~33% e ~78%) com um vale de respiro no meio (~55%)
    return 3.1 + Math.sin(t * Math.PI * 2.5 - 0.4) * 1.6;
  }
  // Peak arc around 65% of set
  const peakPos = 0.65;
  if (t <= peakPos) return 2.0 + (t / peakPos) * 3.0;
  return 5.0 - ((t - peakPos) / (1 - peakPos)) * 1.8;
}

export function autoHarmonizeSetlist(
  setlist: SetlistItem[],
  trackMap: Map<string, Track>,
  targetBpm: number,
  keyLock: boolean,
  options: HarmonizeOptions
): HarmonizeProposal {
  const before = computeSetScorecard(setlist, trackMap, targetBpm, keyLock);
  const validItems = setlist.filter((it) => trackMap.has(it.trackId));
  if (validItems.length <= 2) {
    return {
      items: validItems.map((it) => ({ ...it })),
      before,
      after: before,
      transposeCount: 0,
    };
  }

  const n = validItems.length;
  const fixedFirst = options.lockFirst ? validItems[0] : null;
  const fixedLast = options.lockLast && n > 1 ? validItems[n - 1] : null;

  const pool = validItems.filter(
    (it) => it.uid !== fixedFirst?.uid && it.uid !== fixedLast?.uid
  );

  function edgeScore(
    prevItem: SetlistItem,
    nextItem: SetlistItem,
    nextIdx: number,
    prevArtist: string
  ): number {
    const tA = trackMap.get(prevItem.trackId)!;
    const tB = trackMap.get(nextItem.trackId)!;
    const acA = calculateAcousticState(tA, targetBpm, keyLock, 0);
    const acB = calculateAcousticState(tB, targetBpm, keyLock, 0);
    const rel = evaluatePairRelation(acA.effectiveKey, acB.effectiveKey);

    const bpmDiff = tA.bpm > 0 && tB.bpm > 0 ? Math.abs(tB.bpm - tA.bpm) : 0;
    const bpmPenalty = Math.min(35, bpmDiff * (options.strategy === 'bpm' ? 5 : 2.2));

    const eA = energyOf(tA);
    const eB = energyOf(tB);
    const desiredE = targetEnergyAt(nextIdx, n, options.energyCurve);
    let energyScore = 0;
    if (desiredE !== null) {
      energyScore = -Math.abs(eB - desiredE) * (options.strategy === 'energy' ? 32 : 20);
    } else {
      energyScore = -Math.abs(eB - eA) * 3;
    }

    const harmWeight = options.strategy === 'fluency' ? 1.55 : options.strategy === 'balanced' ? 1.05 : 0.8;
    let total = rel.score * harmWeight - bpmPenalty + energyScore;

    if (options.spaceArtists && tB.artist && tB.artist !== '—' && tB.artist.toLowerCase() === prevArtist.toLowerCase()) {
      total -= 28;
    }
    if (hasVocalHint(tA) && hasVocalHint(tB)) {
      total -= 8;
    }
    return total;
  }

  // Beam search across candidate orderings
  const BEAM_WIDTH = 14;
  interface BeamState {
    order: SetlistItem[];
    used: Set<string>;
    score: number;
  }

  let beams: BeamState[] = [];
  if (fixedFirst) {
    beams.push({ order: [fixedFirst], used: new Set([fixedFirst.uid]), score: 0 });
  } else {
    // Seed beams with best starting candidates based on target start energy
    const startTargetE = targetEnergyAt(0, n, options.energyCurve);
    const sortedStarts = [...pool].sort((a, b) => {
      const tA = trackMap.get(a.trackId)!;
      const tB = trackMap.get(b.trackId)!;
      if (startTargetE !== null) {
        const dA = Math.abs(energyOf(tA) - startTargetE);
        const dB = Math.abs(energyOf(tB) - startTargetE);
        if (dA !== dB) return dA - dB;
      }
      return tA.bpm - tB.bpm;
    });
    for (const startItem of sortedStarts.slice(0, Math.min(8, sortedStarts.length))) {
      beams.push({ order: [startItem], used: new Set([startItem.uid]), score: 0 });
    }
  }

  const targetLen = fixedLast ? n - 1 : n;

  while (beams[0] && beams[0].order.length < targetLen) {
    const nextBeams: BeamState[] = [];
    for (const b of beams) {
      const prev = b.order[b.order.length - 1];
      const prevTrack = trackMap.get(prev.trackId)!;
      const nextIdx = b.order.length;
      const candidates: Array<{ item: SetlistItem; delta: number }> = [];

      for (const cand of pool) {
        if (b.used.has(cand.uid)) continue;
        candidates.push({
          item: cand,
          delta: edgeScore(prev, cand, nextIdx, prevTrack.artist),
        });
      }
      candidates.sort((x, y) => y.delta - x.delta);
      for (const c of candidates.slice(0, 4)) {
        const nextUsed = new Set(b.used);
        nextUsed.add(c.item.uid);
        nextBeams.push({
          order: [...b.order, c.item],
          used: nextUsed,
          score: b.score + c.delta,
        });
      }
    }
    nextBeams.sort((x, y) => y.score - x.score);
    beams = nextBeams.slice(0, BEAM_WIDTH);
  }

  if (fixedLast) {
    beams = beams
      .map((b) => {
        const prev = b.order[b.order.length - 1];
        const prevTrack = trackMap.get(prev.trackId)!;
        const delta = edgeScore(prev, fixedLast, n - 1, prevTrack.artist);
        return {
          order: [...b.order, fixedLast],
          used: b.used,
          score: b.score + delta,
        };
      })
      .sort((x, y) => y.score - x.score);
  }

  const bestOrder = (beams[0]?.order ?? validItems).map((it) => ({
    ...it,
    transpose: options.allowTranspose ? 0 : it.transpose,
  }));

  let transposeCount = 0;
  if (options.allowTranspose) {
    for (let i = 1; i < bestOrder.length; i++) {
      const prevTrack = trackMap.get(bestOrder[i - 1].trackId)!;
      const currTrack = trackMap.get(bestOrder[i].trackId)!;
      const diag = generateTransitionDiagnostics(
        bestOrder[i - 1],
        bestOrder[i],
        prevTrack,
        currTrack,
        targetBpm,
        keyLock
      );
      if (diag.rel.zone === 'red' && diag.fix && Math.abs(diag.fix.st) <= 2) {
        bestOrder[i] = { ...bestOrder[i], transpose: diag.fix.st };
        transposeCount++;
      }
    }
  }

  const after = computeSetScorecard(bestOrder, trackMap, targetBpm, keyLock);
  return { items: bestOrder, before, after, transposeCount };
}

export function curateTracksAntiRepetition(
  sourceTracks: Track[],
  trackMap: Map<string, Track>,
  targetBpm: number,
  keyLock: boolean,
  options: CurationOptions,
  newUid: () => string
): CurationResult {
  const kept: Track[] = [];
  const cuts: CutEntry[] = [];
  const artistCount = new Map<string, number>();
  const keyCount = new Map<string, number>();

  const maxMinutesSec = options.targetValue * 60;
  let totalSec = 0;

  const isLimitReached = () =>
    options.limitMode === 'count'
      ? kept.length >= options.targetValue
      : totalSec >= maxMinutesSec;

  const normArtist = (a: string) => a.trim().toLowerCase() || 'unknown';

  const remaining = [...sourceTracks];

  if (options.lockFirst && remaining.length > 0) {
    const first = remaining.shift()!;
    kept.push(first);
    totalSec += first.playtime || 240;
    artistCount.set(normArtist(first.artist), 1);
    if (first.openKey) keyCount.set(first.openKey, 1);
  }

  if (options.orderMode === 'greedy') {
    const pool = [...remaining];
    while (pool.length > 0 && !isLimitReached()) {
      const last = kept[kept.length - 1] ?? null;
      let bestIdx = -1;
      let bestScore = -Infinity;

      for (let i = 0; i < pool.length; i++) {
        const t = pool[i];
        const aKey = normArtist(t.artist);
        const aCnt = artistCount.get(aKey) ?? 0;
        const kCnt = t.openKey ? keyCount.get(t.openKey) ?? 0 : 0;
        if (options.maxPerArtist > 0 && aCnt >= options.maxPerArtist) continue;
        if (options.maxPerKey > 0 && t.openKey && kCnt >= options.maxPerKey) continue;

        let sc = energyOf(t) * 6;
        if (last) {
          const rel = evaluatePairRelation(last.openKey, t.openKey);
          const bpmDiff = last.bpm > 0 && t.bpm > 0 ? Math.abs(t.bpm - last.bpm) : 0;
          sc += rel.score * 1.3 - bpmDiff * 2;
        }
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }

      if (bestIdx < 0) break;
      const chosen = pool.splice(bestIdx, 1)[0];
      kept.push(chosen);
      totalSec += chosen.playtime || 240;
      const aKey = normArtist(chosen.artist);
      artistCount.set(aKey, (artistCount.get(aKey) ?? 0) + 1);
      if (chosen.openKey) keyCount.set(chosen.openKey, (keyCount.get(chosen.openKey) ?? 0) + 1);
    }

    for (const leftover of pool) {
      const aCnt = artistCount.get(normArtist(leftover.artist)) ?? 0;
      const kCnt = leftover.openKey ? keyCount.get(leftover.openKey) ?? 0 : 0;
      let reason = options.limitMode === 'count' ? 'Limite de faixas atingido' : 'Duração alvo atingida';
      if (options.maxPerArtist > 0 && aCnt >= options.maxPerArtist) {
        reason = `Limite por artista atingido (máx. ${options.maxPerArtist})`;
      } else if (options.maxPerKey > 0 && leftover.openKey && kCnt >= options.maxPerKey) {
        reason = `Limite por tom atingido (máx. ${options.maxPerKey} em ${leftover.openKey})`;
      }
      cuts.push({ track: leftover, reason });
    }
  } else {
    for (const t of remaining) {
      const aKey = normArtist(t.artist);
      const aCnt = artistCount.get(aKey) ?? 0;
      const kCnt = t.openKey ? keyCount.get(t.openKey) ?? 0 : 0;

      if (isLimitReached()) {
        cuts.push({
          track: t,
          reason: options.limitMode === 'count' ? 'Limite de faixas atingido' : 'Duração alvo atingida',
        });
        continue;
      }
      if (options.maxPerArtist > 0 && aCnt >= options.maxPerArtist) {
        cuts.push({ track: t, reason: `Limite por artista atingido (máx. ${options.maxPerArtist})` });
        continue;
      }
      if (options.maxPerKey > 0 && t.openKey && kCnt >= options.maxPerKey) {
        cuts.push({ track: t, reason: `Limite por tom atingido (máx. ${options.maxPerKey} em ${t.openKey})` });
        continue;
      }

      kept.push(t);
      totalSec += t.playtime || 240;
      artistCount.set(aKey, aCnt + 1);
      if (t.openKey) keyCount.set(t.openKey, kCnt + 1);
    }
  }

  let keptItems: SetlistItem[] = kept.map((t) => ({
    uid: newUid(),
    trackId: t.id,
    customNote: '',
    transpose: 0,
    tested: false,
  }));

  if (options.orderMode === 'reharmonize' && keptItems.length > 2) {
    const proposal = autoHarmonizeSetlist(keptItems, trackMap, targetBpm, keyLock, {
      strategy: 'balanced',
      energyCurve: 'peak',
      lockFirst: options.lockFirst,
      lockLast: false,
      allowTranspose: false,
      spaceArtists: true,
    });
    keptItems = proposal.items;
  }

  const card = computeSetScorecard(keptItems, trackMap, targetBpm, keyLock);

  return {
    keptItems,
    cuts,
    totalOriginal: sourceTracks.length,
    durationSec: card.totalDurationSec,
    fluency: card.fluency,
    label: `Curadoria (${keptItems.length} faixas · ${Math.round(card.totalDurationSec / 60)} min)`,
  };
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0:00';
  const s = Math.round(seconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

const TRACK_SOURCE_LABELS: Record<Track['source'], string> = {
  nml: 'Traktor (.nml)',
  rekordbox: 'rekordbox (.xml)',
  vdj: 'VirtualDJ',
  m3u: 'Playlist (.m3u8)',
  csv: 'Planilha (.csv)',
  ai_scan: 'Print (IA)',
  curated: 'Curadoria IA',
  demo: 'Biblioteca Demo',
  manual: 'Edição manual',
};

/**
 * Returns a concise provenance tooltip (inspired by CortexDJ) explaining where
 * a track's metadata (Key/BPM/Energy) and Hot Cues originated.
 */
export function formatTrackProvenance(track: Track, hasLocalAudio = false): string {
  const sourceLabel = TRACK_SOURCE_LABELS[track.source] || track.source;
  const parts: string[] = [`Origem: ${sourceLabel}`];

  const cues = track.cues || [];
  let manualCues = 0;
  let autoCues = 0;
  let hasGrid = false;
  for (const c of cues) {
    if (c.typeLabel === 'Grid' || /^autogrid$/i.test((c.name || '').trim())) {
      hasGrid = true;
      continue;
    }
    if (c.autoGenerated) autoCues++;
    else manualCues++;
  }

  if (manualCues > 0) {
    parts.push(`Cues: ${manualCues} manual/importado(s)`);
  } else if (autoCues > 0) {
    parts.push(`Cues: ${autoCues} auto (Web Audio/frase)`);
  } else {
    parts.push('Cues: nenhum');
  }

  if (hasGrid) parts.push('AutoGrid presente');
  if (hasLocalAudio) parts.push('Áudio local anexado');
  if (track.traktorMeta?.bpmQuality) parts.push(`BPM Quality: ${track.traktorMeta.bpmQuality}`);

  return parts.join(' · ');
}
