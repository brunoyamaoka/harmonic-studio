export type NotationMode = 'openkey' | 'camelot' | 'musical';

export type SetupProfile = 'traktor' | 'rekordbox' | 'cdj';

export type TrackSource =
  | 'nml'
  | 'rekordbox'
  | 'vdj'
  | 'm3u'
  | 'csv'
  | 'ai_scan'
  | 'curated'
  | 'demo'
  | 'manual';

export interface CuePoint {
  name: string;
  startMs: number;
  endMs?: number;
  typeLabel: string;
  hotcue: number | null;
  beat: number;
  bar: number;
}

export type VibeTag = 'Warm-up' | 'Groove' | 'Vocal' | 'Peak/Drop' | 'Reset';

export const VIBE_TAGS: VibeTag[] = ['Warm-up', 'Groove', 'Vocal', 'Peak/Drop', 'Reset'];

export interface Track {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  openKey: string | null;
  color: number; // 0 = unset, 1..7 Traktor/DJ color index
  genre: string;
  label: string;
  comment: string;
  playtime: number; // seconds
  stars: number; // 0..5
  energy: number; // 1..5
  vibes?: VibeTag[];
  isStem: boolean;
  fullPath: string;
  locKey: string;
  cues: CuePoint[];
  source: TrackSource;
}

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
}

export interface SetlistItem {
  uid: string;
  trackId: string;
  customNote: string;
  transpose: number; // -12..+12 semitones
  tested: boolean;
}

export interface SetVersion {
  id: string;
  name: string;
  savedAt: string;
  fluency: number;
  targetBpm: number;
  trackCount: number;
  items: SetlistItem[];
  source: 'local' | 'cloud';
}

export interface CloudLibraryPack {
  id: string;
  name: string;
  sourceType: Exclude<TrackSource, 'manual'>;
  trackCount: number;
  tracks: Track[];
  updatedAt?: string;
}

export interface WorkspacePrefs {
  djName: string;
  setTitle: string;
  setupProfile?: SetupProfile;
  notation: NotationMode;
  selectedKey: string;
  targetBpm: number;
  keyLock: boolean;
  traktorTint: boolean;
  sound: boolean;
  showJourney: boolean;
  sourceName: string;
}

export interface OpenKeyInfo {
  code: string;
  pos: number; // 1..12
  mode: 'm' | 'd';
  camelot: string;
  short: string;
  nameEn: string;
  rootMidi: number;
}

export interface TraktorColorInfo {
  code: number;
  name: string;
  hex: string;
  rbHex: string;
  tint: string;
}

export interface AcousticState {
  deltaPct: number;
  semitonesFromPitch: number;
  totalSemitones: number;
  effectiveKey: string | null;
  keyShifted: boolean;
  artifactRisk: boolean;
  acousticWarning: string | null;
}

export type CompatZone = 'green' | 'yellow' | 'red';

export interface PairRelation {
  zone: CompatZone;
  label: string;
  tag: string;
  score: number;
  advice: string;
}

export interface KeyFixSuggestion {
  st: number;
  newKey: string;
  rel: PairRelation;
}

export interface TransitionDiagnostic {
  rel: PairRelation;
  acA: AcousticState;
  acB: AcousticState;
  bpmDiff: number;
  bpmJumpWarn: boolean;
  vocalClash: boolean;
  phaseAdvice: string;
  stemCueTip: string | null;
  fix: KeyFixSuggestion | null;
}

export interface SetScorecard {
  totalTracks: number;
  totalDurationSec: number;
  avgBpm: number;
  minBpm: number;
  maxBpm: number;
  fluency: number;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  testedCount: number;
  energyArc: number[];
}

export type HarmonizeStrategy = 'balanced' | 'fluency' | 'energy' | 'bpm';
export type EnergyCurveMode = 'keep' | 'asc' | 'peak' | 'desc' | 'wave' | 'plateau' | 'warmup' | 'double_peak';

export interface HarmonizeOptions {
  strategy: HarmonizeStrategy;
  energyCurve: EnergyCurveMode;
  lockFirst: boolean;
  lockLast: boolean;
  allowTranspose: boolean;
  spaceArtists: boolean;
}

export interface HarmonizeProposal {
  items: SetlistItem[];
  before: SetScorecard;
  after: SetScorecard;
  transposeCount: number;
}

export type CurationOrderMode = 'greedy' | 'reharmonize' | 'original';

export interface CurationOptions {
  source: 'setlist' | 'playlist' | 'selection' | 'filtered';
  limitMode: 'count' | 'minutes';
  targetValue: number;
  maxPerArtist: number;
  maxPerKey: number;
  lockFirst: boolean;
  orderMode: CurationOrderMode;
}

export interface CutEntry {
  track: Track;
  reason: string;
}

export interface CurationResult {
  keptItems: SetlistItem[];
  cuts: CutEntry[];
  totalOriginal: number;
  durationSec: number;
  fluency: number;
  label: string;
}

export interface AudioAnalysisSummary {
  energy: number;
  rmsDb: number;
  bassRatio: number;
  dynamics: number;
  vocalRatio?: number;
  detectedBpm?: number;
  detectedOpenKey?: string | null;
  analyzedAt: number;
  fromCache?: boolean;
}

export interface LocalAudioAttachment {
  trackId: string;
  fileName: string;
  file?: File;
  objectUrl: string;
  durationSec: number;
  peaks: number[];
  analysis?: AudioAnalysisSummary;
}

export interface AiScannedRow {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  keyRaw: string;
  openKey: string | null;
  durationSec: number;
  energy: number;
  genre: string;
  comment: string;
  matchedTrackId: string | null;
  selected: boolean;
}
