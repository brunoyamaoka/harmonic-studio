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

const MAX_HEADER_READ_BYTES = 512 * 1024; // 512 KB covers almost all ID3/FLAC/M4A headers quickly

function readUint24BE(view: DataView, offset: number): number {
  return (view.getUint8(offset) << 16) | (view.getUint8(offset + 1) << 8) | view.getUint8(offset + 2);
}

function readSynchsafe32(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  const end = Math.min(bytes.length, offset + length);
  for (let i = offset; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function decodeId3Text(bytes: Uint8Array, encoding: number): string {
  if (bytes.length === 0) return '';
  try {
    if (encoding === 3) {
      return new TextDecoder('utf-8').decode(bytes).replace(/\0+$/g, '').trim();
    }
    if (encoding === 1) {
      // UTF-16 with BOM
      if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        return new TextDecoder('utf-16be').decode(bytes.subarray(2)).replace(/\0+$/g, '').trim();
      }
      if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
        return new TextDecoder('utf-16le').decode(bytes.subarray(2)).replace(/\0+$/g, '').trim();
      }
      return new TextDecoder('utf-16le').decode(bytes).replace(/\0+$/g, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(bytes).replace(/\0+$/g, '').trim();
    }
    return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0+$/g, '').trim();
  } catch {
    return readAscii(bytes, 0, bytes.length).replace(/\0+$/g, '').trim();
  }
}

function splitEncodedNull(bytes: Uint8Array, encoding: number): [Uint8Array, Uint8Array] {
  const isUtf16 = encoding === 1 || encoding === 2;
  if (isUtf16) {
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      if (bytes[i] === 0 && bytes[i + 1] === 0) {
        return [bytes.subarray(0, i), bytes.subarray(i + 2)];
      }
    }
    return [bytes, new Uint8Array(0)];
  }
  const idx = bytes.indexOf(0);
  if (idx < 0) return [bytes, new Uint8Array(0)];
  return [bytes.subarray(0, idx), bytes.subarray(idx + 1)];
}

function parseBpmValue(raw: string): number | undefined {
  const cleaned = raw.replace(',', '.').match(/\d{2,3}(?:\.\d{1,2})?/);
  if (!cleaned) return undefined;
  const val = parseFloat(cleaned[0]);
  if (val >= 55 && val <= 230) return Number(val.toFixed(2));
  return undefined;
}

function applyKeyCandidate(tags: ParsedAudioTags, raw: string) {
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

function parseId3v2At(bytes: Uint8Array, startOffset: number): ParsedAudioTags {
  const tags: ParsedAudioTags = {};
  if (startOffset + 10 > bytes.length) return tags;
  if (readAscii(bytes, startOffset, 3) !== 'ID3') return tags;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const majorVersion = view.getUint8(startOffset + 3);
  const flags = view.getUint8(startOffset + 5);
  const tagSize = readSynchsafe32(view, startOffset + 6);
  const endOffset = Math.min(bytes.length, startOffset + 10 + tagSize);

  let pos = startOffset + 10;
  // Skip extended header if present (bit 6)
  if ((flags & 0x40) !== 0 && pos + 4 <= endOffset) {
    const extSize = majorVersion === 4 ? readSynchsafe32(view, pos) : view.getUint32(pos, false);
    pos += majorVersion === 4 ? extSize : extSize + 4;
  }

  while (pos < endOffset) {
    if (bytes[pos] === 0) break; // Padding

    let frameId = '';
    let frameSize = 0;
    let headerLen = 10;

    if (majorVersion === 2) {
      if (pos + 6 > endOffset) break;
      frameId = readAscii(bytes, pos, 3);
      frameSize = readUint24BE(view, pos + 3);
      headerLen = 6;
    } else {
      if (pos + 10 > endOffset) break;
      frameId = readAscii(bytes, pos, 4);
      frameSize = majorVersion === 4 ? readSynchsafe32(view, pos + 4) : view.getUint32(pos + 4, false);
      headerLen = 10;
    }

    if (frameSize <= 0 || pos + headerLen + frameSize > endOffset) break;
    const payload = bytes.subarray(pos + headerLen, pos + headerLen + frameSize);
    pos += headerLen + frameSize;

    if (payload.length === 0) continue;
    const encoding = payload[0];

    if (frameId === 'TIT2' || frameId === 'TT2') {
      const val = decodeId3Text(payload.subarray(1), encoding);
      if (val) tags.title = val;
    } else if (frameId === 'TPE1' || frameId === 'TP1') {
      const val = decodeId3Text(payload.subarray(1), encoding);
      if (val) tags.artist = val;
    } else if (frameId === 'TBPM' || frameId === 'TBP') {
      const val = decodeId3Text(payload.subarray(1), encoding);
      const bpm = parseBpmValue(val);
      if (bpm) tags.bpm = bpm;
    } else if (frameId === 'TKEY' || frameId === 'TKE') {
      const val = decodeId3Text(payload.subarray(1), encoding);
      applyKeyCandidate(tags, val);
    } else if (frameId === 'TCON' || frameId === 'TCO') {
      const val = decodeId3Text(payload.subarray(1), encoding).replace(/^\(\d+\)\s*/, '');
      if (val) tags.genre = val;
    } else if (frameId === 'TPUB' || frameId === 'TPB') {
      const val = decodeId3Text(payload.subarray(1), encoding);
      if (val) tags.label = val;
    } else if (frameId === 'COMM' || frameId === 'COM') {
      if (payload.length > 4) {
        const [, textBytes] = splitEncodedNull(payload.subarray(4), encoding);
        const val = decodeId3Text(textBytes, encoding);
        if (val) {
          if (!tags.comment) tags.comment = val;
          applyEnergyCandidate(tags, val);
          if (!tags.openKey) {
            const keyMatch = val.match(/\b(1[0-2]|[1-9])[dmAB]\b/);
            if (keyMatch) applyKeyCandidate(tags, keyMatch[0]);
          }
        }
      }
    } else if (frameId === 'TXXX' || frameId === 'TXX') {
      const [descBytes, valBytes] = splitEncodedNull(payload.subarray(1), encoding);
      const desc = decodeId3Text(descBytes, encoding).toLowerCase();
      const val = decodeId3Text(valBytes, encoding);
      if (!val) continue;
      if (desc === 'initialkey' || desc === 'key' || desc === 'initial key') {
        applyKeyCandidate(tags, val);
      } else if (desc === 'bpm' || desc === 'tbpm' || desc === 'tempo') {
        const bpm = parseBpmValue(val);
        if (bpm && !tags.bpm) tags.bpm = bpm;
      } else if (desc === 'energy' || desc === 'energylevel') {
        applyEnergyCandidate(tags, `energy ${val}`);
      } else if ((desc === 'label' || desc === 'publisher') && !tags.label) {
        tags.label = val;
      } else if (desc === 'comment' && !tags.comment) {
        tags.comment = val;
      }
    }
  }

  return tags;
}

function parseFlacVorbisComments(bytes: Uint8Array): ParsedAudioTags {
  const tags: ParsedAudioTags = {};
  if (bytes.length < 8 || readAscii(bytes, 0, 4) !== 'fLaC') return tags;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 4;

  while (pos + 4 <= bytes.length) {
    const header = view.getUint8(pos);
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLen = readUint24BE(view, pos + 1);
    pos += 4;

    if (pos + blockLen > bytes.length) break;

    if (blockType === 4) {
      // VORBIS_COMMENT (little-endian lengths)
      let cPos = pos;
      const blockEnd = pos + blockLen;
      if (cPos + 4 > blockEnd) break;
      const vendorLen = view.getUint32(cPos, true);
      cPos += 4 + vendorLen;
      if (cPos + 4 > blockEnd) break;
      const commentCount = view.getUint32(cPos, true);
      cPos += 4;

      const decoder = new TextDecoder('utf-8');
      for (let i = 0; i < commentCount && cPos + 4 <= blockEnd; i++) {
        const len = view.getUint32(cPos, true);
        cPos += 4;
        if (cPos + len > blockEnd) break;
        const entry = decoder.decode(bytes.subarray(cPos, cPos + len));
        cPos += len;
        const eq = entry.indexOf('=');
        if (eq <= 0) continue;
        const field = entry.slice(0, eq).trim().toUpperCase();
        const val = entry.slice(eq + 1).trim();
        if (!val) continue;

        if (field === 'TITLE' && !tags.title) tags.title = val;
        else if (field === 'ARTIST' && !tags.artist) tags.artist = val;
        else if ((field === 'BPM' || field === 'TEMPO') && !tags.bpm) {
          const bpm = parseBpmValue(val);
          if (bpm) tags.bpm = bpm;
        } else if (field === 'INITIALKEY' || field === 'KEY' || field === 'INITIAL_KEY') {
          applyKeyCandidate(tags, val);
        } else if (field === 'GENRE' && !tags.genre) tags.genre = val;
        else if ((field === 'LABEL' || field === 'PUBLISHER' || field === 'ORGANIZATION') && !tags.label) {
          tags.label = val;
        } else if ((field === 'COMMENT' || field === 'DESCRIPTION') && !tags.comment) {
          tags.comment = val;
          applyEnergyCandidate(tags, val);
          if (!tags.openKey) {
            const keyMatch = val.match(/\b(1[0-2]|[1-9])[dmAB]\b/);
            if (keyMatch) applyKeyCandidate(tags, keyMatch[0]);
          }
        } else if (field === 'ENERGY' || field === 'ENERGYLEVEL') {
          applyEnergyCandidate(tags, `energy ${val}`);
        }
      }
      break;
    }

    pos += blockLen;
    if (isLast) break;
  }

  return tags;
}

function parseMp4Ilst(bytes: Uint8Array, start: number, end: number, tags: ParsedAudioTags) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const utf8 = new TextDecoder('utf-8');
  let pos = start;

  while (pos + 8 <= end) {
    const size = view.getUint32(pos, false);
    if (size < 8 || pos + size > end) break;
    const atomType = readAscii(bytes, pos + 4, 4);
    const atomEnd = pos + size;

    if (atomType === '----') {
      // Freeform atom: mean + name + data
      let sub = pos + 8;
      let fieldName = '';
      let dataVal = '';
      while (sub + 8 <= atomEnd) {
        const subSize = view.getUint32(sub, false);
        if (subSize < 8 || sub + subSize > atomEnd) break;
        const subType = readAscii(bytes, sub + 4, 4);
        if (subType === 'name' && subSize > 12) {
          fieldName = utf8.decode(bytes.subarray(sub + 12, sub + subSize)).trim().toLowerCase();
        } else if (subType === 'data' && subSize > 16) {
          dataVal = utf8.decode(bytes.subarray(sub + 16, sub + subSize)).trim();
        }
        sub += subSize;
      }
      if (fieldName && dataVal) {
        if (fieldName === 'initialkey' || fieldName === 'key') applyKeyCandidate(tags, dataVal);
        else if (fieldName === 'bpm' || fieldName === 'tempo') {
          const bpm = parseBpmValue(dataVal);
          if (bpm && !tags.bpm) tags.bpm = bpm;
        } else if ((fieldName === 'label' || fieldName === 'publisher') && !tags.label) {
          tags.label = dataVal;
        } else if (fieldName === 'energy' || fieldName === 'energylevel') {
          applyEnergyCandidate(tags, `energy ${dataVal}`);
        }
      }
    } else {
      // Standard atom containing 'data' sub-atom
      let sub = pos + 8;
      while (sub + 8 <= atomEnd) {
        const subSize = view.getUint32(sub, false);
        if (subSize < 8 || sub + subSize > atomEnd) break;
        const subType = readAscii(bytes, sub + 4, 4);
        if (subType === 'data' && subSize > 16) {
          const dataType = view.getUint32(sub + 8, false);
          const payload = bytes.subarray(sub + 16, sub + subSize);
          if (atomType === 'tmpo' && (dataType === 21 || dataType === 0) && payload.length >= 2) {
            const bpm = new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getUint16(0, false);
            if (bpm >= 55 && bpm <= 230) tags.bpm = bpm;
          } else {
            const strVal = utf8.decode(payload).replace(/\0+$/g, '').trim();
            if (strVal) {
              if (atomType === '\u00a9nam') tags.title = strVal;
              else if (atomType === '\u00a9ART') tags.artist = strVal;
              else if (atomType === '\u00a9gen') tags.genre = strVal;
              else if (atomType === '\u00a9cmt') {
                tags.comment = strVal;
                applyEnergyCandidate(tags, strVal);
                if (!tags.openKey) {
                  const keyMatch = strVal.match(/\b(1[0-2]|[1-9])[dmAB]\b/);
                  if (keyMatch) applyKeyCandidate(tags, keyMatch[0]);
                }
              }
            }
          }
        }
        sub += subSize;
      }
    }

    pos = atomEnd;
  }
}

function scanMp4Container(bytes: Uint8Array, start: number, end: number, tags: ParsedAudioTags) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = start;

  while (pos + 8 <= end) {
    let size = view.getUint32(pos, false);
    const type = readAscii(bytes, pos + 4, 4);
    let headerSize = 8;

    if (size === 1 && pos + 16 <= end) {
      // 64-bit extended size (skip huge mdat boxes safely)
      const hi = view.getUint32(pos + 8, false);
      const lo = view.getUint32(pos + 12, false);
      size = hi * 4294967296 + lo;
      headerSize = 16;
    } else if (size === 0) {
      size = end - pos;
    }

    if (size < headerSize || pos + size > end) break;
    const atomEnd = pos + size;

    if (type === 'moov' || type === 'udta') {
      scanMp4Container(bytes, pos + headerSize, atomEnd, tags);
    } else if (type === 'meta' && pos + headerSize + 4 <= atomEnd) {
      // 'meta' is a FullBox (4 bytes version/flags before children)
      scanMp4Container(bytes, pos + headerSize + 4, atomEnd, tags);
    } else if (type === 'ilst') {
      parseMp4Ilst(bytes, pos + headerSize, atomEnd, tags);
    }

    pos = atomEnd;
  }
}

function parseWavChunks(bytes: Uint8Array): ParsedAudioTags {
  const tags: ParsedAudioTags = {};
  if (bytes.length < 12 || readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WAVE') {
    return tags;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const utf8 = new TextDecoder('utf-8');
  let pos = 12;

  while (pos + 8 <= bytes.length) {
    const chunkId = readAscii(bytes, pos, 4);
    const chunkSize = view.getUint32(pos + 4, true);
    const dataStart = pos + 8;
    const dataEnd = Math.min(bytes.length, dataStart + chunkSize);

    if (chunkId.toLowerCase() === 'id3 ') {
      const id3Tags = parseId3v2At(bytes, dataStart);
      Object.assign(tags, id3Tags);
    } else if (chunkId === 'LIST' && dataStart + 4 <= dataEnd && readAscii(bytes, dataStart, 4) === 'INFO') {
      let sub = dataStart + 4;
      while (sub + 8 <= dataEnd) {
        const subId = readAscii(bytes, sub, 4);
        const subSize = view.getUint32(sub + 4, true);
        const subEnd = Math.min(dataEnd, sub + 8 + subSize);
        const val = utf8.decode(bytes.subarray(sub + 8, subEnd)).replace(/\0+$/g, '').trim();
        if (val) {
          if (subId === 'INAM' && !tags.title) tags.title = val;
          else if (subId === 'IART' && !tags.artist) tags.artist = val;
          else if (subId === 'IGNR' && !tags.genre) tags.genre = val;
          else if (subId === 'ICMT' && !tags.comment) {
            tags.comment = val;
            applyEnergyCandidate(tags, val);
          }
        }
        sub += 8 + subSize + (subSize % 2);
      }
    }

    pos = dataStart + chunkSize + (chunkSize % 2);
  }

  return tags;
}

/**
 * Reads ID3v2 (MP3/WAV), Vorbis Comments (FLAC), and iTunes atoms (M4A/MP4) directly in the browser.
 * Extracts BPM, Key (Traktor / rekordbox / Mixed In Key), Artist, Title, Genre, Label, Comment, and Energy.
 */
export async function readAudioFileTags(file: File): Promise<ParsedAudioTags> {
  try {
    const headSlice = file.slice(0, Math.min(file.size, MAX_HEADER_READ_BYTES));
    const headBytes = new Uint8Array(await headSlice.arrayBuffer());
    if (headBytes.length < 12) return {};

    // 1. ID3v2 at start (MP3, some FLAC/AIFF)
    if (readAscii(headBytes, 0, 3) === 'ID3') {
      return parseId3v2At(headBytes, 0);
    }

    // 2. FLAC native header
    if (readAscii(headBytes, 0, 4) === 'fLaC') {
      return parseFlacVorbisComments(headBytes);
    }

    // 3. MP4 / M4A container
    if (readAscii(headBytes, 4, 4) === 'ftyp') {
      const tags: ParsedAudioTags = {};
      scanMp4Container(headBytes, 0, headBytes.length, tags);
      // Some M4A files place 'moov' at the end of the file (after mdat)
      if (!tags.title && !tags.bpm && !tags.openKey && file.size > MAX_HEADER_READ_BYTES) {
        const tailSize = Math.min(file.size, MAX_HEADER_READ_BYTES);
        const tailBytes = new Uint8Array(await file.slice(file.size - tailSize).arrayBuffer());
        // Search for 'moov' signature inside tail
        for (let i = 4; i + 4 < tailBytes.length; i++) {
          if (
            tailBytes[i] === 0x6d &&
            tailBytes[i + 1] === 0x6f &&
            tailBytes[i + 2] === 0x6f &&
            tailBytes[i + 3] === 0x76
          ) {
            scanMp4Container(tailBytes, i - 4, tailBytes.length, tags);
            if (tags.title || tags.bpm || tags.openKey) break;
          }
        }
      }
      return tags;
    }

    // 4. WAV RIFF container (LIST/INFO + embedded ID3 chunk at start or end)
    if (readAscii(headBytes, 0, 4) === 'RIFF' && readAscii(headBytes, 8, 4) === 'WAVE') {
      const tags = parseWavChunks(headBytes);
      // Traktor/rekordbox often append the 'id3 ' chunk at the very end of WAV files
      if (!tags.bpm && !tags.openKey && file.size > MAX_HEADER_READ_BYTES) {
        const tailSize = Math.min(file.size, 256 * 1024);
        const tailBytes = new Uint8Array(await file.slice(file.size - tailSize).arrayBuffer());
        for (let i = 0; i + 10 < tailBytes.length; i++) {
          if (tailBytes[i] === 0x49 && tailBytes[i + 1] === 0x44 && tailBytes[i + 2] === 0x33) {
            const tailId3 = parseId3v2At(tailBytes, i);
            Object.assign(tags, tailId3);
            if (tags.bpm || tags.openKey || tags.title) break;
          }
        }
      }
      return tags;
    }

    return {};
  } catch {
    return {};
  }
}
