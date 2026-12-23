import { parseBlob } from 'music-metadata';
import { normalizeKeyString } from './harmonicEngine';

export interface ParsedAudioTags {
  title?: string;
  artist?: string;
  bpm?: number;
  openKey?: string | null;
  keyRaw?: string;
  genre?: string;
  label?: string;
  comment?: string;
  energy?: number;
}

function parseBpmValue(raw: string | number | undefined): number | undefined {
  if (typeof raw === 'number') {
    if (Number.isFinite(raw) && raw >= 55 && raw <= 230) return Number(raw.toFixed(2));
    return undefined;
  }
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(',', '.').match(/\d{2,3}(?:\.\d{1,2})?/);
  if (!cleaned) return undefined;
  const val = parseFloat(cleaned[0]);
  if (val >= 55 && val <= 230) return Number(val.toFixed(2));
  return undefined;
}

function applyKeyCandidate(tags: ParsedAudioTags, raw: string | undefined) {
  if (!raw) return;
  const trimmed = raw.trim();
  if (!trimmed) return;
  const norm = normalizeKeyString(trimmed);
  if (norm && !tags.openKey) {
    tags.openKey = norm;
    tags.keyRaw = trimmed;
  }
}

function applyEnergyCandidate(tags: ParsedAudioTags, raw: string) {
  if (tags.energy) return;
  const m = raw.match(/\bE[:\s]?([1-5])\b/i);
  if (m) {
    tags.energy = Number(m[1]);
    return;
  }
  // Mixed In Key "Energy 1..10" -> map cleanly to 1..5
  const mik = raw.match(/\benergy[:\s]*(\d{1,2})\b/i);
  if (mik) {
    const n = parseInt(mik[1], 10);
    if (n >= 1 && n <= 5) tags.energy = n;
    else if (n >= 6 && n <= 10) tags.energy = Math.min(5, Math.max(1, Math.ceil(n / 2)));
  }
}

function extractNativeTagText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value && typeof value === 'object') {
    const obj = value as { text?: unknown; description?: unknown; value?: unknown };
    if (typeof obj.text === 'string' && obj.text.trim()) return obj.text.trim();
    if (typeof obj.value === 'string' && obj.value.trim()) return obj.value.trim();
  }
  return '';
}

/**
 * Reads audio metadata tags (MP3, WAV, FLAC, M4A, AIFF, OGG) using music-metadata.
 * Extracts BPM, Key (Traktor / rekordbox / Mixed In Key), Artist, Title, Genre, Label, Comment, and Energy.
 */
export async function readAudioFileTags(file: File): Promise<ParsedAudioTags> {
  try {
    const metadata = await parseBlob(file, {
      skipCovers: true,
      duration: false,
    });

    const tags: ParsedAudioTags = {};
    const { common, native } = metadata;

    if (common.title?.trim()) tags.title = common.title.trim();

    const artist = common.artist?.trim() || common.artists?.map((a) => a.trim()).filter(Boolean).join(', ');
    if (artist) tags.artist = artist;

    const commonBpm = parseBpmValue(common.bpm);
    if (commonBpm) tags.bpm = commonBpm;

    if (common.key) {
      applyKeyCandidate(tags, common.key);
    }

    const genre = common.genres?.find((g) => g.trim())?.trim();
    if (genre) tags.genre = genre.replace(/^\(\d+\)\s*/, '');

    const label = common.labels?.find((l) => l.trim())?.trim();
    if (label) tags.label = label;

    if (common.comments?.length) {
      for (const c of common.comments) {
        const text = extractNativeTagText(c);
        if (!text) continue;
        if (!tags.comment) tags.comment = text;
        applyEnergyCandidate(tags, text);
        if (!tags.openKey) {
          const keyMatch = text.match(/\b(1[0-2]|[1-9])[dmAB]\b/);
          if (keyMatch) applyKeyCandidate(tags, keyMatch[0]);
        }
      }
    }

    // Inspect native tags for DJ-specific fields (TKEY, TXXX:initialkey, Vorbis INITIALKEY, iTunes ---- atoms, etc.)
    for (const tagList of Object.values(native)) {
      if (!Array.isArray(tagList)) continue;
      for (const entry of tagList) {
        const id = (entry.id || '').trim();
        const idLower = id.toLowerCase();
        const val = extractNativeTagText(entry.value);
        if (!val) continue;

        if (
          idLower === 'tkey' ||
          idLower === 'tke' ||
          idLower === 'initialkey' ||
          idLower === 'initial_key' ||
          idLower === 'key' ||
          idLower.endsWith(':initialkey') ||
          idLower.endsWith(':initial key') ||
          idLower.endsWith(':key')
        ) {
          applyKeyCandidate(tags, val);
        } else if (
          !tags.bpm &&
          (idLower === 'tbpm' ||
            idLower === 'tbp' ||
            idLower === 'bpm' ||
            idLower === 'tempo' ||
            idLower === 'tmpo' ||
            idLower.endsWith(':bpm') ||
            idLower.endsWith(':tbpm') ||
            idLower.endsWith(':tempo'))
        ) {
          const bpm = parseBpmValue(val);
          if (bpm) tags.bpm = bpm;
        } else if (
          !tags.energy &&
          (idLower === 'energy' ||
            idLower === 'energylevel' ||
            idLower.endsWith(':energy') ||
            idLower.endsWith(':energylevel'))
        ) {
          applyEnergyCandidate(tags, `energy ${val}`);
        } else if (
          !tags.label &&
          (idLower === 'tpub' ||
            idLower === 'tpb' ||
            idLower === 'label' ||
            idLower === 'publisher' ||
            idLower === 'organization' ||
            idLower.endsWith(':label') ||
            idLower.endsWith(':publisher'))
        ) {
          tags.label = val;
        } else if (idLower.startsWith('txxx:')) {
          const desc = idLower.slice(5).trim();
          if (desc === 'initialkey' || desc === 'initial key' || desc === 'key') {
            applyKeyCandidate(tags, val);
          } else if (!tags.bpm && (desc === 'bpm' || desc === 'tbpm' || desc === 'tempo')) {
            const bpm = parseBpmValue(val);
            if (bpm) tags.bpm = bpm;
          } else if (!tags.energy && (desc === 'energy' || desc === 'energylevel')) {
            applyEnergyCandidate(tags, `energy ${val}`);
          } else if (!tags.label && (desc === 'label' || desc === 'publisher')) {
            tags.label = val;
          } else if (!tags.comment && desc === 'comment') {
            tags.comment = val;
            applyEnergyCandidate(tags, val);
          }
        }
      }
    }

    return tags;
  } catch {
    return {};
  }
}
