import type { CuePoint, NotationMode, Playlist, SetVersion, SetlistItem, Track, TrackSource, TraktorMeta, VibeTag } from '../types';
import {
  OPEN_KEY_DATA,
  OPEN_KEY_TO_TRAKTOR_ID,
  TRAKTOR_COLORS,
  TRAKTOR_KEY_ID_TO_OPEN_KEY,
  calculateAcousticState,
  energyOf,
  formatDuration,
  formatKey,
  generateTransitionDiagnostics,
  normalizeKeyString,
  resolveTrackTraktorColor,
} from './harmonicEngine';

const CUE_TYPE_LABELS: Record<number, string> = {
  0: 'Cue',
  1: 'Fade-In',
  2: 'Fade-Out',
  3: 'Load',
  4: 'Grid',
  5: 'Loop',
};

const CUE_LABEL_TO_ID: Record<string, number> = {
  Cue: 0,
  'Fade-In': 1,
  'Fade-Out': 2,
  Load: 3,
  Grid: 4,
  Loop: 5,
};

export function makeUid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const VIBE_MATCHERS: Array<{ tag: VibeTag; re: RegExp }> = [
  { tag: 'Warm-up', re: /\bwarm[\s-]?up\b/i },
  { tag: 'Groove', re: /\bgroove\b/i },
  { tag: 'Vocal', re: /\bvocal\b/i },
  { tag: 'Peak/Drop', re: /\bpeak(?:\/drop)?\b/i },
  { tag: 'Reset', re: /\breset\b/i },
];

export function formatVibeForComment(vibe: VibeTag): string {
  return vibe === 'Peak/Drop' ? 'Peak' : vibe;
}

export function extractVibesFromComment(comment: string): VibeTag[] {
  if (!comment) return [];
  const found: VibeTag[] = [];
  for (const { tag, re } of VIBE_MATCHERS) {
    if (re.test(comment)) found.push(tag);
  }
  return found;
}

export function normPath(p: string): string {
  return String(p || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^file:\/\/(localhost)?/i, '')
    .toLowerCase();
}

export function normText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function xmlEsc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function csvEsc(val: unknown): string {
  const s = String(val ?? '');
  if (/[;"\n\r,]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function parseDurationString(raw: string | undefined): number {
  if (!raw) return 0;
  const s = raw.trim();
  if (/^\d+$/.test(s)) return Number(s);
  const parts = s.split(':').map((x) => Number(x));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function rekordboxHexToTraktorColor(hex: string | null): number {
  if (!hex) return 0;
  const norm = hex.trim().toUpperCase();
  for (const c of Object.values(TRAKTOR_COLORS)) {
    if (c.rbHex.toUpperCase() === norm) return c.code;
  }
  // Approximate RGB match
  const m = norm.match(/(?:0X|#)([0-9A-F]{6})/);
  if (!m) return 0;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  if (r > 200 && g < 90 && b < 90) return 1; // Red
  if (r > 200 && g >= 90 && g < 200 && b < 90) return 2; // Orange
  if (r > 190 && g > 190 && b < 100) return 3; // Yellow
  if (g > 160 && r < 140 && b < 140) return 4; // Green
  if (b > 160 && r < 120) return 5; // Blue
  if (b > 130 && r > 90 && g < 100) return 6; // Violet
  if (r > 180 && b > 120) return 7; // Magenta
  return 0;
}

function buildTraktorFilePath(loc: Element | null): string {
  if (!loc) return '';
  const v = loc.getAttribute('VOLUME') || '';
  const d = (loc.getAttribute('DIR') || '').replace(/\/:/g, '/');
  const f = loc.getAttribute('FILE') || '';
  if (/^[A-Za-z]:$/.test(v)) return (v + d + f).replace(/\//g, '\\');
  return d + f;
}

function buildTraktorLocationKey(loc: Element | null): string {
  if (!loc) return '';
  return (loc.getAttribute('VOLUME') || '') + (loc.getAttribute('DIR') || '') + (loc.getAttribute('FILE') || '');
}

export interface ParsedLibraryBundle {
  tracks: Track[];
  playlists: Playlist[];
  sourceLabel: string;
  sourceType: Exclude<TrackSource, 'manual'>;
}

export function parseTraktorNML(xmlText: string, fileName: string): ParsedLibraryBundle {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Arquivo Traktor .nml inválido.');
  }

  const entryNodes = Array.from(doc.querySelectorAll('COLLECTION > ENTRY'));
  const parsed: Track[] = [];
  const locMap = new Map<string, string>();

  entryNodes.forEach((entry, index) => {
    const title = entry.getAttribute('TITLE') || 'Untitled Track';
    const artist = entry.getAttribute('ARTIST') || '—';
    const loc = entry.querySelector('LOCATION');
    const fullPath = buildTraktorFilePath(loc);
    const locKey = buildTraktorLocationKey(loc);
    const isStem = /\.stem\.(m4a|mp4)$/i.test(fullPath);

    const tempo = entry.querySelector('TEMPO');
    const bpm = tempo ? parseFloat(tempo.getAttribute('BPM') || '0') || 0 : 0;

    const info = entry.querySelector('INFO');
    const comment = info?.getAttribute('COMMENT') || '';
    const genre = info?.getAttribute('GENRE') || '';
    const label = info?.getAttribute('LABEL') || '';
    const playtime = info ? parseInt(info.getAttribute('PLAYTIME') || '0', 10) || 0 : 0;
    const rawRating = info ? parseInt(info.getAttribute('RATING') || '0', 10) || 0 : 0;
    const stars = Math.min(5, Math.max(0, Math.round(rawRating / 51)));
    const rawColor = info ? parseInt(info.getAttribute('COLOR') || '0', 10) || 0 : 0;
    const color = rawColor >= 1 && rawColor <= 7 ? rawColor : 0;
    const infoKey = info?.getAttribute('KEY') || '';

    const kn = entry.querySelector('MUSICAL_KEY');
    let openKey: string | null = null;
    if (kn && kn.hasAttribute('VALUE')) {
      const v = parseInt(kn.getAttribute('VALUE') || '', 10);
      if (!Number.isNaN(v) && TRAKTOR_KEY_ID_TO_OPEN_KEY[v]) {
        openKey = TRAKTOR_KEY_ID_TO_OPEN_KEY[v];
      }
    }
    if (!openKey && infoKey) openKey = normalizeKeyString(infoKey);
    if (!openKey && comment) {
      const m = comment.match(/(?:KEY[:\s]*)?(1[0-2]|[1-9])[dmAB]\b/i);
      if (m) openKey = normalizeKeyString(m[0].replace(/KEY[:\s]*/i, ''));
    }

    const cues: CuePoint[] = [];
    entry.querySelectorAll('CUE_V2').forEach((c) => {
      const startMs = parseFloat(c.getAttribute('START') || '0') || 0;
      const lenMs = parseFloat(c.getAttribute('LEN') || '0') || 0;
      const cType = parseInt(c.getAttribute('TYPE') || '0', 10) || 0;
      const hc = parseInt(c.getAttribute('HOTCUE') || '-1', 10);
      const beat = bpm > 0 ? Math.round((startMs / 1000) * (bpm / 60)) : 0;
      cues.push({
        name: c.getAttribute('NAME') || 'Cue',
        startMs,
        ...(lenMs > 0 ? { endMs: Math.round(startMs + lenMs) } : {}),
        typeLabel: CUE_TYPE_LABELS[cType] || 'Cue',
        hotcue: hc >= 0 ? hc + 1 : null,
        beat,
        bar: Math.floor(beat / 4) + 1,
      });
    });
    cues.sort((a, b) => a.startMs - b.startMs);

    const em = comment.match(/\bE[:\s]?([1-5])\b/i);
    const vibes = extractVibesFromComment(comment);
    const id = `nml_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const loudnessEl = entry.querySelector('LOUDNESS');
    const traktorMeta: TraktorMeta = {};
    const audioId = entry.getAttribute('AUDIO_ID');
    if (audioId) traktorMeta.audioId = audioId;
    const lockAttr = entry.getAttribute('LOCK');
    if (lockAttr) traktorMeta.lock = lockAttr;
    const lockModTime = entry.getAttribute('LOCK_MODIFICATION_TIME');
    if (lockModTime) traktorMeta.lockModTime = lockModTime;
    const volumeId = loc?.getAttribute('VOLUMEID');
    if (volumeId) traktorMeta.volumeId = volumeId;
    const bitrateAttr = info?.getAttribute('BITRATE');
    if (bitrateAttr && !Number.isNaN(parseInt(bitrateAttr, 10))) traktorMeta.bitrate = parseInt(bitrateAttr, 10);
    const filesizeAttr = info?.getAttribute('FILESIZE');
    if (filesizeAttr && !Number.isNaN(parseInt(filesizeAttr, 10))) traktorMeta.filesize = parseInt(filesizeAttr, 10);
    const flagsAttr = info?.getAttribute('FLAGS');
    if (flagsAttr && !Number.isNaN(parseInt(flagsAttr, 10))) traktorMeta.flags = parseInt(flagsAttr, 10);
    const playtimeFloat = info?.getAttribute('PLAYTIME_FLOAT');
    if (playtimeFloat) traktorMeta.playtimeFloat = playtimeFloat;
    const importDate = info?.getAttribute('IMPORT_DATE');
    if (importDate) traktorMeta.importDate = importDate;
    const lastPlayed = info?.getAttribute('LAST_PLAYED');
    if (lastPlayed) traktorMeta.lastPlayed = lastPlayed;
    const playcountAttr = info?.getAttribute('PLAYCOUNT');
    if (playcountAttr && !Number.isNaN(parseInt(playcountAttr, 10))) traktorMeta.playcount = parseInt(playcountAttr, 10);
    const releaseDate = info?.getAttribute('RELEASE_DATE');
    if (releaseDate) traktorMeta.releaseDate = releaseDate;
    const coverArtId = info?.getAttribute('COVERARTID');
    if (coverArtId) traktorMeta.coverArtId = coverArtId;
    const bpmQuality = tempo?.getAttribute('BPM_QUALITY');
    if (bpmQuality) traktorMeta.bpmQuality = bpmQuality;
    if (loudnessEl) {
      traktorMeta.loudness = {
        ...(loudnessEl.getAttribute('PEAK_DB') ? { peakDb: loudnessEl.getAttribute('PEAK_DB')! } : {}),
        ...(loudnessEl.getAttribute('PERCEIVED_DB') ? { perceivedDb: loudnessEl.getAttribute('PERCEIVED_DB')! } : {}),
        ...(loudnessEl.getAttribute('ANALYZED_DB') ? { analyzedDb: loudnessEl.getAttribute('ANALYZED_DB')! } : {}),
      };
    }

    const track: Track = {
      id,
      title,
      artist,
      bpm: Number(bpm.toFixed(2)),
      openKey,
      color,
      genre,
      label,
      comment,
      playtime,
      stars,
      energy: em ? Number(em[1]) : stars || 3,
      ...(vibes.length > 0 ? { vibes } : {}),
      isStem,
      fullPath,
      locKey,
      cues,
      source: 'nml',
      ...(Object.keys(traktorMeta).length > 0 ? { traktorMeta } : {}),
    };
    parsed.push(track);
    if (locKey) locMap.set(locKey, id);
  });

  const playlists: Playlist[] = [];
  doc.querySelectorAll("PLAYLISTS NODE[TYPE='PLAYLIST']").forEach((node) => {
    const name = node.getAttribute('NAME') || '';
    if (!name || name === '_LOOPS' || name === '_RECORDINGS') return;
    const ids: string[] = [];
    const seen = new Set<string>();
    node.querySelectorAll('PLAYLIST > ENTRY > PRIMARYKEY').forEach((pk) => {
      const k = pk.getAttribute('KEY') || '';
      const matched = locMap.get(k);
      if (matched && !seen.has(matched)) {
        seen.add(matched);
        ids.push(matched);
      }
    });
    if (ids.length > 0) {
      playlists.push({ id: makeUid('pl'), name, trackIds: ids });
    }
  });

  if (parsed.length === 0) {
    throw new Error('Nenhuma faixa encontrada dentro deste arquivo Traktor .nml.');
  }

  return {
    tracks: parsed,
    playlists,
    sourceLabel: `Traktor NML: ${fileName}`,
    sourceType: 'nml',
  };
}

export function parseRekordboxXML(xmlText: string, fileName: string): ParsedLibraryBundle {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Arquivo XML do rekordbox inválido.');
  }

  const trackNodes = Array.from(doc.querySelectorAll('COLLECTION > TRACK'));
  if (trackNodes.length === 0) {
    throw new Error('Nenhuma entrada <TRACK> encontrada no XML do rekordbox.');
  }

  const parsed: Track[] = [];
  const rbIdMap = new Map<string, string>();

  trackNodes.forEach((node, index) => {
    const rbId = node.getAttribute('TrackID') || String(index);
    const title = node.getAttribute('Name') || 'Untitled Track';
    const artist = node.getAttribute('Artist') || '—';
    const bpm = parseFloat(node.getAttribute('AverageBpm') || '0') || 0;
    const tonality = node.getAttribute('Tonality') || '';
    const comment = node.getAttribute('Comments') || '';
    const genre = node.getAttribute('Genre') || '';
    const label = node.getAttribute('Label') || '';
    const playtime = parseInt(node.getAttribute('TotalTime') || '0', 10) || 0;
    const rawRating = parseInt(node.getAttribute('Rating') || '0', 10) || 0;
    const stars = Math.min(5, Math.max(0, Math.round(rawRating / 51)));
    const color = rekordboxHexToTraktorColor(node.getAttribute('Colour'));

    const rawLocation = node.getAttribute('Location') || '';
    let fullPath = rawLocation;
    try {
      fullPath = decodeURIComponent(fullPath).replace(/^file:\/\/localhost/i, '');
    } catch {
      fullPath = fullPath.replace(/^file:\/\/localhost/i, '');
    }

    let openKey = normalizeKeyString(tonality);
    if (!openKey && comment) {
      const m = comment.match(/(?:KEY[:\s]*)?(1[0-2]|[1-9])[dmAB]\b/i);
      if (m) openKey = normalizeKeyString(m[0].replace(/KEY[:\s]*/i, ''));
    }

    const cues: CuePoint[] = [];
    node.querySelectorAll('POSITION_MARK').forEach((pm) => {
      const startSec = parseFloat(pm.getAttribute('Start') || '0') || 0;
      const endAttr = pm.getAttribute('End');
      const endSec = endAttr ? parseFloat(endAttr) : NaN;
      const startMs = Math.round(startSec * 1000);
      const endMs = !Number.isNaN(endSec) && endSec > startSec ? Math.round(endSec * 1000) : undefined;
      const pmType = pm.getAttribute('Type') || '0';
      const num = parseInt(pm.getAttribute('Num') || '-1', 10);
      const beat = bpm > 0 ? Math.round(startSec * (bpm / 60)) : 0;
      cues.push({
        name: pm.getAttribute('Name') || (num >= 0 ? `Hot Cue ${String.fromCharCode(65 + num)}` : 'Memory Cue'),
        startMs,
        endMs,
        typeLabel: pmType === '4' ? 'Loop' : pmType === '1' ? 'Fade-In' : pmType === '2' ? 'Fade-Out' : 'Cue',
        hotcue: num >= 0 ? num + 1 : null,
        beat,
        bar: Math.floor(beat / 4) + 1,
      });
    });
    cues.sort((a, b) => a.startMs - b.startMs);

    const em = comment.match(/\bE[:\s]?([1-5])\b/i);
    const vibes = extractVibesFromComment(comment);
    const id = `rb_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;

    parsed.push({
      id,
      title,
      artist,
      bpm: Number(bpm.toFixed(2)),
      openKey,
      color,
      genre,
      label,
      comment,
      playtime,
      stars,
      energy: em ? Number(em[1]) : stars || 3,
      ...(vibes.length > 0 ? { vibes } : {}),
      isStem: /\.stem\.(m4a|mp4)$/i.test(fullPath),
      fullPath,
      locKey: rawLocation,
      cues,
      source: 'rekordbox',
    });
    rbIdMap.set(rbId, id);
  });

  const playlists: Playlist[] = [];
  doc.querySelectorAll("PLAYLISTS NODE[Type='1']").forEach((plNode) => {
    const name = plNode.getAttribute('Name') || '';
    if (!name) return;
    const ids: string[] = [];
    const seen = new Set<string>();
    plNode.querySelectorAll('TRACK').forEach((ref) => {
      const key = ref.getAttribute('Key') || '';
      const mapped = rbIdMap.get(key);
      if (mapped && !seen.has(mapped)) {
        seen.add(mapped);
        ids.push(mapped);
      }
    });
    if (ids.length > 0) {
      playlists.push({ id: makeUid('pl'), name, trackIds: ids });
    }
  });

  return {
    tracks: parsed,
    playlists,
    sourceLabel: `rekordbox XML: ${fileName}`,
    sourceType: 'rekordbox',
  };
}

export function parseVirtualDJXML(xmlText: string, fileName: string): ParsedLibraryBundle {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Invalid VirtualDJ XML file.');
  }

  const songs = Array.from(doc.querySelectorAll('Song'));
  if (songs.length === 0) {
    throw new Error('No <Song> entries found in VirtualDJ database XML.');
  }

  const parsed: Track[] = songs.map((song, index) => {
    const fullPath = song.getAttribute('FilePath') || '';
    const tags = song.querySelector('Tags');
    const scan = song.querySelector('Scan');
    const fallbackTitle = fullPath.split(/[\\/]/).pop()?.replace(/\.[a-z0-9]+$/i, '') || `Track ${index + 1}`;
    const title = tags?.getAttribute('Title') || fallbackTitle;
    const artist = tags?.getAttribute('Author') || '—';
    const genre = tags?.getAttribute('Genre') || '';
    const comment = tags?.getAttribute('Comment') || '';
    const stars = Math.min(5, Math.max(0, parseInt(tags?.getAttribute('Stars') || '0', 10) || 0));
    const playtime = Math.round(parseFloat(song.querySelector('Infos')?.getAttribute('SongLength') || '0') || 0);

    // VirtualDJ stores seconds-per-beat in Scan@Bpm
    const rawSpb = parseFloat(scan?.getAttribute('Bpm') || '0') || 0;
    const bpm = rawSpb > 0 && rawSpb < 5 ? Number((60 / rawSpb).toFixed(2)) : Number(rawSpb.toFixed(2));
    const openKey = normalizeKeyString(scan?.getAttribute('Key') || tags?.getAttribute('Key') || '');

    const cues: CuePoint[] = [];
    song.querySelectorAll('Poi').forEach((poi) => {
      const pType = poi.getAttribute('Type') || '';
      if (pType !== 'cue' && pType !== 'remix') return;
      const startSec = parseFloat(poi.getAttribute('Pos') || '0') || 0;
      const num = parseInt(poi.getAttribute('Num') || '-1', 10);
      const beat = bpm > 0 ? Math.round(startSec * (bpm / 60)) : 0;
      cues.push({
        name: poi.getAttribute('Name') || (num > 0 ? `Cue ${num}` : 'Cue'),
        startMs: Math.round(startSec * 1000),
        typeLabel: 'Cue',
        hotcue: num > 0 ? num : null,
        beat,
        bar: Math.floor(beat / 4) + 1,
      });
    });

    return {
      id: `vdj_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      title,
      artist,
      bpm,
      openKey,
      color: 0,
      genre,
      label: '',
      comment,
      playtime,
      stars,
      energy: stars || 3,
      isStem: /\.stem\./i.test(fullPath),
      fullPath,
      locKey: '',
      cues,
      source: 'vdj',
    };
  });

  return {
    tracks: parsed,
    playlists: [{ id: makeUid('pl'), name: fileName.replace(/\.xml$/i, ''), trackIds: parsed.map((t) => t.id) }],
    sourceLabel: `VirtualDJ XML: ${fileName}`,
    sourceType: 'vdj',
  };
}

export function parseM3U(text: string, fileName: string): ParsedLibraryBundle {
  const lines = text.split(/\r?\n/);
  const tracks: Track[] = [];
  let pending: { dur: number; display: string } | null = null;

  lines.forEach((rawLine, idx) => {
    const l = rawLine.trim();
    if (!l) return;
    if (/^#EXTINF:/i.test(l)) {
      const m = l.match(/^#EXTINF:\s*(-?\d+)\s*,\s*(.*)$/i);
      pending = { dur: m ? Number(m[1]) : 0, display: m ? m[2] : '' };
      return;
    }
    if (l.startsWith('#')) return;

    const fullPath = l;
    let artist = '—';
    let title = fullPath.split(/[\\/]/).pop()?.replace(/\.[a-z0-9]+$/i, '') || `Track ${idx + 1}`;
    if (pending?.display) {
      const parts = pending.display.split(' - ');
      if (parts.length >= 2) {
        artist = parts[0].trim();
        title = parts.slice(1).join(' - ').trim();
      } else {
        title = pending.display.trim();
      }
    }
    tracks.push({
      id: `m3u_${Date.now().toString(36)}_${idx}`,
      title,
      artist,
      bpm: 0,
      openKey: null,
      color: 0,
      genre: '',
      label: '',
      comment: '',
      playtime: pending && pending.dur > 0 ? pending.dur : 0,
      stars: 0,
      energy: 3,
      isStem: /\.stem\./i.test(fullPath),
      fullPath,
      locKey: '',
      cues: [],
      source: 'm3u',
    });
    pending = null;
  });

  if (tracks.length === 0) throw new Error('No playable track entries found in M3U playlist.');

  return {
    tracks,
    playlists: [{ id: makeUid('pl'), name: fileName.replace(/\.(m3u8?|txt)$/i, ''), trackIds: tracks.map((t) => t.id) }],
    sourceLabel: `M3U: ${fileName}`,
    sourceType: 'm3u',
  };
}

export function extractRowFromFreeTextLine(line: string): {
  title: string;
  artist: string;
  bpm: number;
  keyRaw: string;
  energy: number;
} | null {
  const clean = line.trim();
  if (!clean || clean.length < 3) return null;

  // Strip leading numbering like "01. " or "1) "
  let work = clean.replace(/^\d{1,3}[.)\-\s]+/, '').trim();
  if (!work) return null;

  let bpm = 0;
  const bpmMatch = work.match(/\b(6[0-9]|[7-9]\d|1\d\d|2[0-2]\d)(?:[.,](\d{1,2}))?\s*(?:bpm)?\b/i);
  if (bpmMatch) {
    bpm = parseFloat(bpmMatch[0].replace(/bpm/i, '').replace(',', '.').trim()) || 0;
    work = work.replace(bpmMatch[0], ' ').trim();
  }

  let keyRaw = '';
  const keyMatch = work.match(/\b(1[0-2]|[1-9])[mdAB]\b|\b([A-G][#b]?(?:maj|min|m)?)\b/);
  if (keyMatch) {
    const candidate = keyMatch[0];
    if (normalizeKeyString(candidate)) {
      keyRaw = candidate;
      work = work.replace(candidate, ' ').trim();
    }
  }

  let energy = 3;
  const eMatch = work.match(/\bE[:\s]?([1-5])\b/i);
  if (eMatch) {
    energy = Number(eMatch[1]);
    work = work.replace(eMatch[0], ' ').trim();
  }

  work = work.replace(/\s*\|\s*/g, ' - ').replace(/\s{2,}/g, ' ').replace(/^[\s\-|]+|[\s\-|]+$/g, '');
  if (!work) return null;

  let artist = '—';
  let title = work;
  const dashParts = work.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    artist = dashParts[0].trim();
    title = dashParts.slice(1).join(' - ').trim();
  }

  return { title, artist, bpm: Number(bpm.toFixed(2)), keyRaw, energy };
}

export function parseCSVTracks(text: string, fileName: string): ParsedLibraryBundle {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) throw new Error('CSV file is empty.');

  const first = lines[0];
  const sep =
    first.includes('\t')
      ? '\t'
      : first.split(';').length >= first.split(',').length
        ? ';'
        : ',';
  const header = first
    .split(sep)
    .map((h) => h.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const hasHeader =
    /title|titulo|faixa|name/.test(first.toLowerCase()) &&
    /bpm|key|tom|artist|artista/.test(first.toLowerCase());

  const idx: Record<string, number> = {};
  if (hasHeader) {
    header.forEach((h, i) => {
      if (/title|titulo|faixa|name/.test(h)) idx.title = i;
      else if (/artist|artista/.test(h)) idx.artist = i;
      else if (/bpm|tempo/.test(h)) idx.bpm = i;
      else if (/key|tom|tonalidade/.test(h)) idx.key = i;
      else if (/energia|energy/.test(h)) idx.energy = i;
      else if (/duracao|duration|playtime|time/.test(h)) idx.dur = i;
      else if (/path|caminho|arquivo|location/.test(h)) idx.path = i;
      else if (/comment|comentario/.test(h)) idx.comment = i;
      else if (/genre|genero/.test(h)) idx.genre = i;
    });
  }

  const body = hasHeader ? lines.slice(1) : lines;
  const tracks: Track[] = [];

  body.forEach((line, i) => {
    if (hasHeader) {
      const c = line.split(sep).map((x) => x.trim().replace(/^"|"$/g, ''));
      const title = c[idx.title] || '';
      if (!title) return;
      const artist = c[idx.artist] || '—';
      const bpm = parseFloat(String(c[idx.bpm] || '').replace(',', '.')) || 0;
      const keyRaw = c[idx.key] || '';
      const energy = Math.min(5, Math.max(1, parseInt(String(c[idx.energy] || '').replace(/\D/g, ''), 10) || 3));
      const playtime = parseDurationString(c[idx.dur]);
      const fullPath = c[idx.path] || '';
      const comment = c[idx.comment] || '';
      const genre = c[idx.genre] || '';

      tracks.push({
        id: `csv_${Date.now().toString(36)}_${i}`,
        title,
        artist,
        bpm: Number(bpm.toFixed(2)),
        openKey: normalizeKeyString(keyRaw),
        color: 0,
        genre,
        label: '',
        comment,
        playtime,
        stars: 0,
        energy,
        isStem: /\.stem\./i.test(fullPath),
        fullPath,
        locKey: '',
        cues: [],
        source: 'csv',
      });
    } else {
      const r = extractRowFromFreeTextLine(line);
      if (!r) return;
      tracks.push({
        id: `csv_${Date.now().toString(36)}_${i}`,
        title: r.title,
        artist: r.artist,
        bpm: r.bpm,
        openKey: normalizeKeyString(r.keyRaw),
        color: 0,
        genre: '',
        label: '',
        comment: '',
        playtime: 0,
        stars: 0,
        energy: r.energy,
        isStem: false,
        fullPath: '',
        locKey: '',
        cues: [],
        source: 'csv',
      });
    }
  });

  if (tracks.length === 0) throw new Error('No valid tracks parsed from CSV.');

  return {
    tracks,
    playlists: [{ id: makeUid('pl'), name: fileName.replace(/\.(csv|txt)$/i, ''), trackIds: tracks.map((t) => t.id) }],
    sourceLabel: `CSV: ${fileName}`,
    sourceType: 'csv',
  };
}

export function detectAndParseDJFile(text: string, fileName: string): ParsedLibraryBundle {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.nml') || /<NML\b/i.test(text)) {
    return parseTraktorNML(text, fileName);
  }
  if (/<DJ_PLAYLISTS\b/i.test(text)) {
    return parseRekordboxXML(text, fileName);
  }
  if (/<VirtualDJ_Database\b/i.test(text)) {
    return parseVirtualDJXML(text, fileName);
  }
  if (lower.endsWith('.xml')) {
    if (/<COLLECTION\b[^>]*ENTRIES=/i.test(text)) return parseTraktorNML(text, fileName);
    return parseRekordboxXML(text, fileName);
  }
  if (lower.endsWith('.m3u') || lower.endsWith('.m3u8')) {
    return parseM3U(text, fileName);
  }
  return parseCSVTracks(text, fileName);
}

export function buildEnrichedComment(
  track: Track,
  setItem?: SetlistItem,
  nextTrack?: Track | null,
  notation: NotationMode = 'openkey'
): string {
  let base = String(track.comment || '').trim();
  // Strip previously exported Harmonic Studio summary prefixes or legacy KEY:/E: tags
  base = base
    .replace(/^(?:(?:1[0-2]|[1-9])[dmAB]\s*·\s*|[A-G][#b]?m?\s*·\s*)?E[1-5](?:\s*·\s*(?:Warm-up|Groove|Vocal|Peak(?:\/Drop)?|Reset)(?:\s*,\s*(?:Warm-up|Groove|Vocal|Peak(?:\/Drop)?|Reset))*)?(?:\s*\|\s*|$)/i, '')
    .replace(/\s*\|\s*(?:KEY|E|KEYADJ|NEXT|TRANS):[^|]*/gi, '')
    .replace(/\s*\|\s*CLOSER\b/gi, '')
    .replace(/^(?:KEY|E|KEYADJ|NEXT|TRANS):[^|]*\|\s*/i, '')
    .replace(/^(?:KEY|E|KEYADJ|NEXT|TRANS):.*$/i, '')
    .replace(/^CLOSER$/i, '')
    .trim();

  const summaryParts: string[] = [];
  if (track.openKey) {
    summaryParts.push(formatKey(track.openKey, notation));
  }
  summaryParts.push(`E${energyOf(track)}`);
  if (track.vibes && track.vibes.length > 0) {
    summaryParts.push(track.vibes.map(formatVibeForComment).join(', '));
  }

  const parts: string[] = [summaryParts.join(' · ')];
  if (base) parts.push(base);
  if (setItem?.transpose) {
    parts.push(`KEYADJ:${setItem.transpose > 0 ? '+' : ''}${setItem.transpose}st`);
  }
  if (nextTrack) {
    parts.push(`NEXT:${nextTrack.title}`);
  } else if (setItem) {
    parts.push('CLOSER');
  }
  if (setItem?.customNote?.trim()) {
    parts.push(`TRANS:${setItem.customNote.trim()}`);
  }
  return parts.join(' | ');
}

function encodeFilePathToRekordboxUri(pathStr: string): string {
  const normalized = pathStr.replace(/\\/g, '/').replace(/^\/+/, '');
  const segments = normalized.split('/').map((seg, idx) => {
    // Keep Windows drive letter (e.g. "C:") unencoded so rekordbox resolves C:/...
    if (idx === 0 && /^[A-Za-z]:$/.test(seg)) return seg;
    return encodeURIComponent(seg);
  });
  return `file://localhost/${segments.join('/')}`;
}

function nmlLocFromTrack(t: Track): { key: string; volume: string; dir: string; file: string } | null {
  if (t.locKey && t.locKey.includes('/:')) {
    const i = t.locKey.indexOf('/:');
    const volume = t.locKey.slice(0, i);
    const parts = t.locKey.slice(i).split('/:').filter(Boolean);
    const file = parts.pop() || '';
    const dir = '/:' + parts.join('/:') + (parts.length ? '/:' : '');
    return { key: t.locKey, volume, dir, file };
  }
  const winMatch = String(t.fullPath || '').match(/^([A-Za-z]:)[\\/](.*[\\/])([^\\/]+)$/);
  if (winMatch) {
    const dirs = winMatch[2].split(/[\\/]/).filter(Boolean);
    const dir = '/:' + dirs.join('/:') + '/:';
    return { key: winMatch[1] + dir + winMatch[3], volume: winMatch[1], dir, file: winMatch[3] };
  }
  const unixMatch = String(t.fullPath || '').match(/^\/(.*\/)([^/]+)$/);
  if (unixMatch) {
    const dirs = unixMatch[1].split('/').filter(Boolean);
    const dir = '/:' + dirs.join('/:') + (dirs.length ? '/:' : '');
    return { key: 'Macintosh HD' + dir + unixMatch[2], volume: 'Macintosh HD', dir, file: unixMatch[2] };
  }
  return null;
}

export function buildTraktorNMLXml(
  setlist: SetlistItem[],
  trackMap: Map<string, Track>,
  setTitle: string
): { xml: string; exportedCount: number; skippedCount: number; autoColoredCount: number } {
  const entries = new Map<
    string,
    { track: Track; loc: { key: string; volume: string; dir: string; file: string }; colorCode: number; comment: string }
  >();
  const keys: string[] = [];
  let skippedCount = 0;
  let autoColoredCount = 0;

  setlist.forEach((item, idx) => {
    const track = trackMap.get(item.trackId);
    if (!track) return;
    const loc = nmlLocFromTrack(track);
    if (!loc) {
      skippedCount++;
      return;
    }
    const nextItem = setlist[idx + 1];
    const nextTrack = nextItem ? trackMap.get(nextItem.trackId) ?? null : null;
    const resolved = resolveTrackTraktorColor(track);
    if (resolved.source === 'scale' && resolved.code > 0) autoColoredCount++;
    const comment = buildEnrichedComment(track, item, nextTrack, 'openkey');

    keys.push(loc.key);
    if (!entries.has(loc.key)) {
      entries.set(loc.key, { track, loc, colorCode: resolved.code, comment });
    }
  });

  if (keys.length === 0) {
    throw new Error('Nenhuma faixa possui caminho local real. Importe seu collection.nml ou rekordbox.xml primeiro.');
  }

  const uuid = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(16)).replace(/-/g, '');
  const plName = `${setTitle || 'Harmonic Studio Set'} ${new Date().toISOString().slice(0, 10)}`;

  let xml = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n';
  xml += '<NML VERSION="19">\n';
  xml += '<HEAD COMPANY="www.native-instruments.com" PROGRAM="Traktor"/>\n';
  xml += `<COLLECTION ENTRIES="${entries.size}">\n`;

  entries.forEach(({ track, loc, colorCode, comment }) => {
    const tm = track.traktorMeta;
    const entryAttrs: string[] = [];
    if (tm?.audioId) entryAttrs.push(`AUDIO_ID="${xmlEsc(tm.audioId)}"`);
    if (tm?.lock) entryAttrs.push(`LOCK="${xmlEsc(tm.lock)}"`);
    if (tm?.lockModTime) entryAttrs.push(`LOCK_MODIFICATION_TIME="${xmlEsc(tm.lockModTime)}"`);
    const extraEntryAttrs = entryAttrs.length > 0 ? ` ${entryAttrs.join(' ')}` : '';
    xml += `<ENTRY TITLE="${xmlEsc(track.title)}" ARTIST="${xmlEsc(track.artist)}"${extraEntryAttrs}>\n`;

    const volIdAttr = tm?.volumeId ? ` VOLUMEID="${xmlEsc(tm.volumeId)}"` : '';
    xml += `<LOCATION DIR="${xmlEsc(loc.dir)}" FILE="${xmlEsc(loc.file)}" VOLUME="${xmlEsc(loc.volume)}"${volIdAttr}/>\n`;

    const infoAttrs: string[] = [];
    if (tm?.bitrate != null) infoAttrs.push(`BITRATE="${tm.bitrate}"`);
    if (tm?.coverArtId) infoAttrs.push(`COVERARTID="${xmlEsc(tm.coverArtId)}"`);
    if (tm?.filesize != null) infoAttrs.push(`FILESIZE="${tm.filesize}"`);
    if (tm?.flags != null) infoAttrs.push(`FLAGS="${tm.flags}"`);
    if (tm?.importDate) infoAttrs.push(`IMPORT_DATE="${xmlEsc(tm.importDate)}"`);
    if (tm?.lastPlayed) infoAttrs.push(`LAST_PLAYED="${xmlEsc(tm.lastPlayed)}"`);
    if (tm?.playcount != null) infoAttrs.push(`PLAYCOUNT="${tm.playcount}"`);
    if (tm?.playtimeFloat) infoAttrs.push(`PLAYTIME_FLOAT="${xmlEsc(tm.playtimeFloat)}"`);
    if (tm?.releaseDate) infoAttrs.push(`RELEASE_DATE="${xmlEsc(tm.releaseDate)}"`);
    const extraInfoAttrs = infoAttrs.length > 0 ? ` ${infoAttrs.join(' ')}` : '';
    const colorAttr = colorCode >= 1 && colorCode <= 7 ? ` COLOR="${colorCode}"` : '';
    xml += `<INFO PLAYTIME="${track.playtime || 0}"${colorAttr}${extraInfoAttrs} GENRE="${xmlEsc(track.genre || '')}" COMMENT="${xmlEsc(comment)}"/>\n`;

    if (track.bpm) {
      const q = tm?.bpmQuality || '100.000000';
      xml += `<TEMPO BPM="${track.bpm}" BPM_QUALITY="${xmlEsc(q)}"/>\n`;
    }
    if (tm?.loudness && (tm.loudness.peakDb || tm.loudness.perceivedDb || tm.loudness.analyzedDb)) {
      const lAttrs: string[] = [];
      if (tm.loudness.peakDb) lAttrs.push(`PEAK_DB="${xmlEsc(tm.loudness.peakDb)}"`);
      if (tm.loudness.perceivedDb) lAttrs.push(`PERCEIVED_DB="${xmlEsc(tm.loudness.perceivedDb)}"`);
      if (tm.loudness.analyzedDb) lAttrs.push(`ANALYZED_DB="${xmlEsc(tm.loudness.analyzedDb)}"`);
      xml += `<LOUDNESS ${lAttrs.join(' ')}/>\n`;
    }
    if (track.openKey && OPEN_KEY_TO_TRAKTOR_ID[track.openKey] !== undefined) {
      xml += `<MUSICAL_KEY VALUE="${OPEN_KEY_TO_TRAKTOR_ID[track.openKey]}"/>\n`;
    }
    const emittedGridMs: number[] = [];
    let dispOrder = 0;
    track.cues.forEach((c) => {
      const start = c.startMs || (c.beat ? (c.beat * 60000) / (track.bpm || 120) : 0);
      const isGrid = c.typeLabel === 'Grid' || /^autogrid$/i.test((c.name || '').trim());
      if (isGrid) {
        if (emittedGridMs.some((ms) => Math.abs(ms - start) <= 10)) return;
        emittedGridMs.push(start);
      }
      const tid = isGrid ? 4 : (CUE_LABEL_TO_ID[c.typeLabel] ?? 0);
      // Grid markers and unassigned cues MUST use HOTCUE="-1" in Traktor NML so they do not collide with Hot Cue 1 (HOTCUE="0")
      const hotcueIdx = !isGrid && c.hotcue != null && c.hotcue >= 1 ? c.hotcue - 1 : -1;
      const lenMs = c.typeLabel === 'Loop' && c.endMs && c.endMs > start ? c.endMs - start : 0;
      xml += `<CUE_V2 NAME="${xmlEsc(c.name)}" DISP_ORDER="${dispOrder++}" TYPE="${tid}" HOTCUE="${hotcueIdx}" START="${start.toFixed(3)}" LEN="${lenMs.toFixed(6)}"/>\n`;
    });
    xml += '</ENTRY>\n';
  });

  xml += '</COLLECTION>\n<PLAYLISTS>\n<NODE TYPE="FOLDER" NAME="$ROOT">\n<SUBNODES COUNT="1">\n';
  xml += `<NODE TYPE="PLAYLIST" NAME="${xmlEsc(plName)}">\n`;
  xml += `<PLAYLIST ENTRIES="${keys.length}" TYPE="LIST" UUID="${uuid}">\n`;
  keys.forEach((k) => {
    xml += `<ENTRY><PRIMARYKEY TYPE="TRACK" KEY="${xmlEsc(k)}"/></ENTRY>\n`;
  });
  xml += '</PLAYLIST>\n</NODE>\n</SUBNODES>\n</NODE>\n</PLAYLISTS>\n</NML>\n';

  return { xml, exportedCount: keys.length, skippedCount, autoColoredCount };
}

export function exportSetlistTraktorNML(
  setlist: SetlistItem[],
  trackMap: Map<string, Track>,
  setTitle: string
): { exportedCount: number; skippedCount: number; autoColoredCount: number } {
  const { xml, exportedCount, skippedCount, autoColoredCount } = buildTraktorNMLXml(setlist, trackMap, setTitle);
  downloadTextFile(
    `HarmonicStudio_Traktor_${new Date().toISOString().slice(0, 10)}.nml`,
    xml,
    'application/xml;charset=utf-8'
  );
  return { exportedCount, skippedCount, autoColoredCount };
}

export function buildRekordboxXML(
  setlist: SetlistItem[],
  trackMap: Map<string, Track>,
  setTitle: string,
  notation: NotationMode = 'camelot'
): { xml: string; exportedCount: number; placeholderPathCount: number } {
  const ordered = setlist
    .map((item, idx) => ({ item, idx, track: trackMap.get(item.trackId) }))
    .filter((x): x is { item: SetlistItem; idx: number; track: Track } => Boolean(x.track));

  if (ordered.length === 0) {
    throw new Error('Setlist está vazio.');
  }

  const commentNotation: NotationMode = notation === 'openkey' ? 'camelot' : notation;
  const plName = `${setTitle || 'Harmonic Studio Set'} ${new Date().toISOString().slice(0, 10)}`;
  let placeholderPathCount = 0;

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<DJ_PLAYLISTS Version="1.0.0">\n';
  xml += '<PRODUCT Name="Harmonic Studio" Version="2.0.0" Company="Harmonic Studio"/>\n';
  xml += `<COLLECTION Entries="${ordered.length}">\n`;

  ordered.forEach(({ item, idx, track }) => {
    const rbId = idx + 1;
    const nextTrack = ordered[idx + 1]?.track ?? null;
    const comment = buildEnrichedComment(track, item, nextTrack, commentNotation);
    const color = resolveTrackTraktorColor(track);
    const colourAttr = color.info ? ` Colour="${color.info.rbHex}"` : '';
    const tonality = track.openKey && OPEN_KEY_DATA[track.openKey] ? OPEN_KEY_DATA[track.openKey].camelot : '';

    let locUrl = '';
    if (track.source === 'rekordbox' && track.locKey && /^file:\/\//i.test(track.locKey)) {
      locUrl = track.locKey;
    } else if (track.fullPath) {
      locUrl = /^file:\/\//i.test(track.fullPath)
        ? track.fullPath
        : encodeFilePathToRekordboxUri(track.fullPath);
    } else {
      placeholderPathCount++;
      locUrl = encodeFilePathToRekordboxUri(`/Music/${track.artist} - ${track.title}.wav`);
    }

    xml += `<TRACK TrackID="${rbId}" Name="${xmlEsc(track.title)}" Artist="${xmlEsc(track.artist)}" Genre="${xmlEsc(track.genre || '')}" Label="${xmlEsc(track.label || '')}" TotalTime="${track.playtime || 0}" AverageBpm="${(track.bpm || 0).toFixed(2)}" Tonality="${xmlEsc(tonality)}" Rating="${(track.stars || 0) * 51}" Comments="${xmlEsc(comment)}"${colourAttr} Location="${xmlEsc(locUrl)}">\n`;

    const gridCue = track.cues.find((c) => c.typeLabel === 'Grid' || /^autogrid$/i.test((c.name || '').trim()));
    if (track.bpm > 0 && gridCue) {
      const inizioSec = Math.max(0, (gridCue.startMs || 0) / 1000);
      xml += `<TEMPO Inizio="${inizioSec.toFixed(3)}" Bpm="${track.bpm.toFixed(2)}" Metro="4/4" Battito="1"/>\n`;
    }

    track.cues.forEach((c) => {
      // Do not export Traktor beatgrid markers as Rekordbox POSITION_MARK cues
      if (c.typeLabel === 'Grid' || /^autogrid$/i.test((c.name || '').trim())) return;
      const startSecNum = (c.startMs || 0) / 1000;
      const startSec = startSecNum.toFixed(3);
      const num = c.hotcue != null && c.hotcue >= 1 ? c.hotcue - 1 : -1;
      const isLoop = c.typeLabel === 'Loop';
      const pmType = isLoop ? '4' : '0';
      if (isLoop) {
        const defaultLoopSec = track.bpm > 0 ? (8 * 60) / track.bpm : 4;
        const endSecNum = c.endMs && c.endMs > c.startMs ? c.endMs / 1000 : startSecNum + defaultLoopSec;
        xml += `<POSITION_MARK Name="${xmlEsc(c.name)}" Type="${pmType}" Start="${startSec}" End="${endSecNum.toFixed(3)}" Num="${num}"/>\n`;
      } else {
        xml += `<POSITION_MARK Name="${xmlEsc(c.name)}" Type="${pmType}" Start="${startSec}" Num="${num}"/>\n`;
      }
    });
    xml += '</TRACK>\n';
  });

  xml += '</COLLECTION>\n<PLAYLISTS>\n<NODE Type="0" Name="ROOT" Count="1">\n';
  xml += `<NODE Name="${xmlEsc(plName)}" Type="1" KeyType="0" Entries="${ordered.length}">\n`;
  ordered.forEach((_, idx) => {
    xml += `<TRACK Key="${idx + 1}"/>\n`;
  });
  xml += '</NODE>\n</NODE>\n</PLAYLISTS>\n</DJ_PLAYLISTS>\n';

  return { xml, exportedCount: ordered.length, placeholderPathCount };
}

export function exportSetlistRekordboxXML(
  setlist: SetlistItem[],
  trackMap: Map<string, Track>,
  setTitle: string,
  notation: NotationMode = 'camelot'
): { exportedCount: number; placeholderPathCount: number } {
  const { xml, exportedCount, placeholderPathCount } = buildRekordboxXML(setlist, trackMap, setTitle, notation);
  downloadTextFile(
    `HarmonicStudio_rekordbox_${new Date().toISOString().slice(0, 10)}.xml`,
    xml,
    'application/xml;charset=utf-8'
  );
  return { exportedCount, placeholderPathCount };
}

export function exportSetlistM3U8(setlist: SetlistItem[], trackMap: Map<string, Track>, setTitle: string) {
  if (setlist.length === 0) throw new Error('Setlist is empty.');
  const lines = ['#EXTM3U', `#PLAYLIST:${setTitle || 'Harmonic Studio Set'}`];
  setlist.forEach((item) => {
    const t = trackMap.get(item.trackId);
    if (!t) return;
    lines.push(`#EXTINF:${t.playtime || -1},${t.artist} - ${t.title}`);
    lines.push(t.fullPath || `${t.artist} - ${t.title}.wav`);
  });
  downloadTextFile(
    `HarmonicStudio_Set_${new Date().toISOString().slice(0, 10)}.m3u8`,
    lines.join('\r\n'),
    'audio/x-mpegurl;charset=utf-8'
  );
}

export function exportSetlistCSV(
  setlist: SetlistItem[],
  trackMap: Map<string, Track>,
  targetBpm: number,
  keyLock: boolean,
  notation: NotationMode
) {
  if (setlist.length === 0) throw new Error('Setlist is empty.');
  const rows: unknown[][] = [
    [
      'order',
      'title',
      'artist',
      'bpm',
      'key',
      'effective_key',
      'transpose_st',
      'delta_pct',
      'energy',
      'duration',
      'transition',
      'zone',
      'suggested_fix',
      'dj_note',
      'tested',
      'path',
      'comment',
    ],
  ];

  setlist.forEach((item, idx) => {
    const t = trackMap.get(item.trackId);
    if (!t) return;
    const ac = calculateAcousticState(t, targetBpm, keyLock, item.transpose || 0);
    const nextItem = setlist[idx + 1];
    const nextTrack = nextItem ? trackMap.get(nextItem.trackId) : undefined;
    const diag =
      nextItem && nextTrack
        ? generateTransitionDiagnostics(item, nextItem, t, nextTrack, targetBpm, keyLock)
        : null;

    rows.push([
      idx + 1,
      t.title,
      t.artist,
      t.bpm,
      formatKey(t.openKey, notation),
      formatKey(ac.effectiveKey, notation),
      item.transpose || 0,
      ac.deltaPct.toFixed(1),
      energyOf(t),
      formatDuration(t.playtime),
      diag ? diag.rel.label : 'Closer',
      diag ? diag.rel.zone : '',
      diag?.fix ? `${diag.fix.st > 0 ? '+' : ''}${diag.fix.st}st -> ${formatKey(diag.fix.newKey, notation)}` : '',
      item.customNote || '',
      item.tested ? 'yes' : 'no',
      t.fullPath || '',
      t.comment || '',
    ]);
  });

  const csv = '\uFEFF' + rows.map((r) => r.map(csvEsc).join(';')).join('\n');
  downloadTextFile(
    `HarmonicStudio_Set_${new Date().toISOString().slice(0, 10)}.csv`,
    csv,
    'text/csv;charset=utf-8'
  );
}

export function buildDJScriptText(
  setlist: SetlistItem[],
  trackMap: Map<string, Track>,
  setTitle: string,
  djName: string,
  targetBpm: number,
  keyLock: boolean,
  notation: NotationMode
): string {
  const lines: string[] = [];
  lines.push(`${setTitle || 'Set Harmonic Studio'}${djName ? ` — ${djName}` : ''}`);
  lines.push(`Target BPM (BPM alvo): ${targetBpm} | Key Lock: ${keyLock ? 'LIGADO' : 'DESLIGADO'} | Faixas: ${setlist.length}`);
  lines.push('------------------------------------------------------------');

  let elapsedSec = 0;
  setlist.forEach((item, idx) => {
    const t = trackMap.get(item.trackId);
    if (!t) return;
    const ac = calculateAcousticState(t, targetBpm, keyLock, item.transpose || 0);
    const ts = formatDuration(elapsedSec);
    const keyTxt = formatKey(ac.effectiveKey, notation);
    const trTxt = item.transpose ? ` [${item.transpose > 0 ? '+' : ''}${item.transpose}st]` : '';
    lines.push(
      `${String(idx + 1).padStart(2, '0')}. [${ts}] ${t.artist} - ${t.title} (${t.bpm || '?'} BPM | ${keyTxt}${trTxt} | E${energyOf(t)})`
    );
    if (item.customNote.trim()) {
      lines.push(`    Nota: ${item.customNote.trim()}`);
    }
    const nextItem = setlist[idx + 1];
    const nextTrack = nextItem ? trackMap.get(nextItem.trackId) : undefined;
    if (nextItem && nextTrack) {
      const diag = generateTransitionDiagnostics(item, nextItem, t, nextTrack, targetBpm, keyLock);
      lines.push(`    -> ${diag.rel.label} (${diag.rel.tag}): ${diag.phaseAdvice}`);
    }
    elapsedSec += Math.max(120, Math.round((t.playtime || 240) * 0.78));
  });

  return lines.join('\n');
}

export interface BackupPayload {
  app: string;
  version: number;
  exportedAt: string;
  djName: string;
  setTitle: string;
  selectedKey: string;
  targetBpm: number;
  notation: NotationMode;
  tracks: Track[];
  playlists: Playlist[];
  setlist: SetlistItem[];
  versions: SetVersion[];
}

export function exportFullBackupJSON(payload: Omit<BackupPayload, 'app' | 'version' | 'exportedAt'>) {
  const full: BackupPayload = {
    app: 'HarmonicStudio',
    version: 3,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  downloadTextFile(
    `HarmonicStudio_Backup_${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(full, null, 2),
    'application/json;charset=utf-8'
  );
}
