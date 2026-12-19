import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, ClipboardPaste, Loader2, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { AiScannedRow, NotationMode, Track } from '../types';
import {
  autoHarmonizeSetlist,
  computeSetScorecard,
  formatKey,
  getKeyColor,
  normalizeKeyString,
} from '../lib/harmonicEngine';
import { extractRowFromFreeTextLine, makeUid, normText } from '../lib/djParsers';

interface AiScreenshotModalProps {
  isOpen: boolean;
  tracks: Track[];
  targetBpm: number;
  keyLock: boolean;
  notation: NotationMode;
  onClose: () => void;
  onApplyTracks: (newTracks: Track[], orderedIds: string[], playlistName: string) => void;
}

export const AiScreenshotModal: React.FC<AiScreenshotModalProps> = ({
  isOpen,
  tracks,
  targetBpm,
  keyLock,
  notation,
  onClose,
  onApplyTracks,
}) => {
  const [tab, setTab] = useState<'vision' | 'paste'>('vision');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/png');
  const [detectedSoftware, setDetectedSoftware] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rows, setRows] = useState<AiScannedRow[]>([]);
  const [pasteText, setPasteText] = useState('');
  const [crateName, setCrateName] = useState('Set Lido por IA');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const libraryLookup = useMemo(() => {
    const map = new Map<string, Track>();
    tracks.forEach((t) => {
      map.set(`${normText(t.title)}|${normText(t.artist)}`, t);
      map.set(normText(t.title), t);
    });
    return map;
  }, [tracks]);

  const matchToLibrary = (title: string, artist: string): Track | null => {
    return (
      libraryLookup.get(`${normText(title)}|${normText(artist)}`) ||
      libraryLookup.get(normText(title)) ||
      null
    );
  };

  const scanDataUrl = async (dataUrl: string, mime: string) => {
    setImagePreview(dataUrl);
    setImageMime(mime);
    setErrorMsg(null);
    setIsScanning(true);

    try {
      const res = await fetch('/api/analyze-screenshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: mime,
          sourceHint: 'Print de playlist de DJ (Traktor Pro 4, rekordbox, Serato, VirtualDJ, Beatport)',
        }),
      });
      const payload = (await res.json()) as {
        error?: string;
        detectedSoftware?: string;
        tracks?: Array<{
          title: string;
          artist: string;
          bpm: number;
          keyRaw: string;
          durationSec?: number;
          energy?: number;
          genre?: string;
          comment?: string;
        }>;
      };

      if (!res.ok) {
        throw new Error(payload.error || `Erro no servidor (${res.status})`);
      }

      setDetectedSoftware(payload.detectedSoftware || 'Playlist detectada');
      const parsedRows: AiScannedRow[] = (payload.tracks || []).map((t) => {
        const matched = matchToLibrary(t.title, t.artist);
        const openKey = normalizeKeyString(t.keyRaw) || matched?.openKey || null;
        return {
          id: makeUid('scan'),
          title: t.title,
          artist: t.artist || matched?.artist || '—',
          bpm: t.bpm || matched?.bpm || 0,
          keyRaw: t.keyRaw || (openKey ? formatKey(openKey, notation) : ''),
          openKey,
          durationSec: t.durationSec || matched?.playtime || 0,
          energy: t.energy || matched?.energy || 3,
          genre: t.genre || matched?.genre || '',
          comment: t.comment || '',
          matchedTrackId: matched?.id || null,
          selected: true,
        };
      });

      setRows(parsedRows);
      if (parsedRows.length === 0) {
        setErrorMsg('Nenhuma linha de música foi detectada nesta imagem. Tente recortar mais perto da tabela de faixas.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao analisar o print.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecione um print em formato PNG, JPG ou WebP.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void scanDataUrl(reader.result, file.type || 'image/png');
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!isOpen || tab !== 'vision') return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            e.preventDefault();
            handleImageFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, tab]);

  const parseOfflineText = () => {
    setErrorMsg(null);
    const lines = pasteText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const parsed: AiScannedRow[] = [];
    for (const line of lines) {
      const r = extractRowFromFreeTextLine(line);
      if (!r) continue;
      const matched = matchToLibrary(r.title, r.artist);
      const openKey = normalizeKeyString(r.keyRaw) || matched?.openKey || null;
      parsed.push({
        id: makeUid('txt'),
        title: r.title,
        artist: r.artist !== '—' ? r.artist : matched?.artist || '—',
        bpm: r.bpm || matched?.bpm || 0,
        keyRaw: r.keyRaw || (openKey ? formatKey(openKey, notation) : ''),
        openKey,
        durationSec: matched?.playtime || 0,
        energy: r.energy || matched?.energy || 3,
        genre: matched?.genre || '',
        comment: '',
        matchedTrackId: matched?.id || null,
        selected: true,
      });
    }
    setRows(parsed);
    setDetectedSoftware('Texto colado offline');
    if (parsed.length === 0) {
      setErrorMsg('Não foi possível extrair faixas do texto colado.');
    }
  };

  const previewDiagnosis = useMemo(() => {
    const active = rows.filter((r) => r.selected);
    if (active.length < 2) return null;
    const tempMap = new Map<string, Track>();
    const tempItems = active.map((r) => {
      const t: Track = {
        id: r.id,
        title: r.title,
        artist: r.artist,
        bpm: r.bpm,
        openKey: r.openKey,
        color: 0,
        genre: r.genre,
        label: '',
        comment: r.comment,
        playtime: r.durationSec || 240,
        stars: 0,
        energy: r.energy || 3,
        isStem: false,
        fullPath: '',
        locKey: '',
        cues: [],
        source: 'ai_scan',
      };
      tempMap.set(t.id, t);
      return { uid: r.id, trackId: t.id, customNote: '', transpose: 0, tested: false };
    });
    const orig = computeSetScorecard(tempItems, tempMap, targetBpm, keyLock);
    const opt = autoHarmonizeSetlist(tempItems, tempMap, targetBpm, keyLock, {
      strategy: 'balanced',
      energyCurve: 'peak',
      lockFirst: false,
      lockLast: false,
      allowTranspose: false,
      spaceArtists: true,
    });
    return { orig, opt };
  }, [rows, targetBpm, keyLock]);

  const commitRows = (harmonizeOrder: boolean) => {
    const active = rows.filter((r) => r.selected && r.title.trim());
    if (active.length === 0) return;

    const existingMap = new Map(tracks.map((t) => [t.id, t]));
    const newTracks: Track[] = [];
    const orderedTracks: Track[] = [];

    active.forEach((r) => {
      const existing = r.matchedTrackId ? existingMap.get(r.matchedTrackId) : undefined;
      if (existing) {
        orderedTracks.push(existing);
      } else {
        const created: Track = {
          id: makeUid('scan'),
          title: r.title.trim(),
          artist: r.artist.trim() || '—',
          bpm: r.bpm || 0,
          openKey: r.openKey,
          color: 0,
          genre: r.genre.trim(),
          label: '',
          comment: r.comment.trim(),
          playtime: r.durationSec || 0,
          stars: 0,
          energy: Math.min(5, Math.max(1, r.energy || 3)),
          isStem: false,
          fullPath: '',
          locKey: '',
          cues: [],
          source: 'ai_scan',
        };
        newTracks.push(created);
        orderedTracks.push(created);
      }
    });

    let finalIds = orderedTracks.map((t) => t.id);
    if (harmonizeOrder && orderedTracks.length > 2) {
      const tmpMap = new Map(orderedTracks.map((t) => [t.id, t]));
      const tmpItems = orderedTracks.map((t) => ({
        uid: makeUid('it'),
        trackId: t.id,
        customNote: '',
        transpose: 0,
        tested: false,
      }));
      const proposal = autoHarmonizeSetlist(tmpItems, tmpMap, targetBpm, keyLock, {
        strategy: 'balanced',
        energyCurve: 'peak',
        lockFirst: false,
        lockLast: false,
        allowTranspose: false,
        spaceArtists: true,
      });
      finalIds = proposal.items.map((it) => it.trackId);
    }

    onApplyTracks(newTracks, finalIds, crateName.trim() || 'Set Lido por IA');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="studio-surface rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Camera className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Leitor de Print e Tracklist por IA
              </h2>
              <p className="text-xs text-slate-400">
                Cole (Ctrl+V) ou envie um print do Traktor, rekordbox, Serato, VirtualDJ ou Beatport para extrair as faixas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1e2533] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 flex items-center justify-between gap-3">
          <div className="inline-flex bg-[#0d1016] border border-[#222938] rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setTab('vision')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                tab === 'vision' ? 'bg-[#1f2737] text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Print com IA (Imagem)
            </button>
            <button
              type="button"
              onClick={() => setTab('paste')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                tab === 'paste' ? 'bg-[#1f2737] text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Colar Texto / CSV (Offline)
            </button>
          </div>

          <input
            type="text"
            value={crateName}
            onChange={(e) => setCrateName(e.target.value)}
            placeholder="Nome da pasta / playlist"
            className="studio-input px-3 py-1.5 rounded-lg text-xs w-52"
          />
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {tab === 'vision' ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageFile(f);
                    e.target.value = '';
                  }}
                />
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) handleImageFile(f);
                  }}
                  className="rounded-xl border-2 border-dashed border-[#2a3347] hover:border-sky-400/60 bg-[#0d1016] p-5 text-center cursor-pointer transition-colors min-h-[190px] flex flex-col items-center justify-center gap-2"
                >
                  {imagePreview ? (
                    <img
                      src={imagePreview}
                      alt="Print da playlist enviado"
                      className="max-h-48 w-auto rounded-lg object-contain border border-[#232b3b]"
                    />
                  ) : (
                    <>
                      <Upload className="w-7 h-7 text-sky-400" />
                      <p className="text-xs font-medium text-slate-200">
                        Clique, arraste ou aperte Ctrl+V para colar o print
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Lê tabelas do Traktor Pro 4, rekordbox, Serato, VirtualDJ, Spotify e Beatport
                      </p>
                    </>
                  )}
                </div>

                {imagePreview && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 truncate">
                      {detectedSoftware ? `Detectado: ${detectedSoftware}` : 'Pronto'}
                    </span>
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => void scanDataUrl(imagePreview, imageMime)}
                      className="text-sky-400 hover:text-sky-300 font-medium cursor-pointer disabled:opacity-50"
                    >
                      Ler imagem novamente
                    </button>
                  </div>
                )}
              </div>

              <div className="md:col-span-7 flex flex-col justify-center">
                {isScanning ? (
                  <div className="p-8 rounded-xl bg-[#0d1016] border border-[#1f2533] flex flex-col items-center gap-3 text-center">
                    <Loader2 className="w-7 h-7 text-sky-400 animate-spin" />
                    <p className="text-sm font-medium text-slate-100">Lendo a playlist com IA…</p>
                    <p className="text-xs text-slate-400">
                      Identificando títulos, artistas, BPMs, tonalidades (Key) e cruzando com sua biblioteca.
                    </p>
                  </div>
                ) : previewDiagnosis ? (
                  <div className="p-4 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Diagnóstico Harmônico do Print
                      </span>
                      <span className="font-mono text-xs text-slate-400">
                        {rows.filter((r) => r.selected).length} selecionadas ·{' '}
                        {rows.filter((r) => r.matchedTrackId).length} já na biblioteca
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-lg bg-[#131823] border border-[#222a3a]">
                        <div className="text-[11px] text-slate-400">Ordem do Print</div>
                        <div className="text-xl font-mono font-bold text-slate-100 mt-0.5 tabular-nums">
                          {previewDiagnosis.orig.fluency}% fluidez
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {previewDiagnosis.orig.greenCount} suaves · {previewDiagnosis.orig.redCount} choques
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                        <div className="text-[11px] text-emerald-300">Ordem Auto-Harmonizada</div>
                        <div className="text-xl font-mono font-bold text-emerald-300 mt-0.5 tabular-nums">
                          {previewDiagnosis.opt.after.fluency}% fluidez
                        </div>
                        <div className="text-[11px] text-emerald-300/80 mt-0.5">
                          {previewDiagnosis.opt.after.greenCount} suaves · {previewDiagnosis.opt.after.redCount} choques
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 rounded-xl bg-[#0d1016] border border-[#1f2533] text-xs text-slate-400 space-y-2 leading-relaxed">
                    <p className="font-semibold text-slate-200">Dicas para uma leitura perfeita</p>
                    <p>1. Tire print mostrando as colunas de Título, Artista, BPM e Key (Tom).</p>
                    <p>2. Sistemas Open Key (1m/8d), Camelot (8A/11B) e Musical (Am/F#m) são convertidos automaticamente.</p>
                    <p>3. Se a música já existir na sua biblioteca importada, mantemos o caminho real do arquivo e seus Cue Points.</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'Cole uma faixa por linha, ex.:\n01. Klara Vance - Midnight Horizon | 122 BPM | 1m | E2\n02. Nils Lindqvist - Solstice Pulse 123 9A'}
                className="studio-input w-full rounded-xl p-3 text-xs font-mono"
              />
              <button
                type="button"
                onClick={parseOfflineText}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Extrair Faixas do Texto
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {rows.length > 0 && (
            <div className="rounded-xl border border-[#222938] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0d1016] border-b border-[#1f2533] text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-2 px-3 w-8">Usar</th>
                      <th className="py-2 px-2">Título</th>
                      <th className="py-2 px-2">Artista</th>
                      <th className="py-2 px-2 w-20">BPM</th>
                      <th className="py-2 px-2 w-24">Key (Tom)</th>
                      <th className="py-2 px-2 w-16">Energia</th>
                      <th className="py-2 px-2 w-28">Biblioteca</th>
                      <th className="py-2 px-2 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a1f2c]">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-[#161c27]">
                        <td className="py-1.5 px-3">
                          <input
                            type="checkbox"
                            checked={r.selected}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) => (x.id === r.id ? { ...x, selected: e.target.checked } : x))
                              )
                            }
                            className="accent-sky-400 cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={r.title}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) => (x.id === r.id ? { ...x, title: e.target.value } : x))
                              )
                            }
                            className="studio-input w-full px-2 py-1 rounded text-xs"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={r.artist}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) => (x.id === r.id ? { ...x, artist: e.target.value } : x))
                              )
                            }
                            className="studio-input w-full px-2 py-1 rounded text-xs"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            step={0.1}
                            value={r.bpm || ''}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) =>
                                  x.id === r.id ? { ...x, bpm: parseFloat(e.target.value) || 0 } : x
                                )
                              )
                            }
                            className="studio-input w-full px-2 py-1 rounded text-xs font-mono"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={r.keyRaw}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRows((prev) =>
                                  prev.map((x) =>
                                    x.id === r.id
                                      ? { ...x, keyRaw: val, openKey: normalizeKeyString(val) }
                                      : x
                                  )
                                );
                              }}
                              className="studio-input w-16 px-1.5 py-1 rounded text-xs font-mono"
                            />
                            {r.openKey && (
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: getKeyColor(r.openKey) }}
                                title={formatKey(r.openKey, notation)}
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={r.energy}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) =>
                                  x.id === r.id
                                    ? { ...x, energy: Math.min(5, Math.max(1, Number(e.target.value) || 3)) }
                                    : x
                                )
                              )
                            }
                            className="studio-input w-14 px-2 py-1 rounded text-xs font-mono"
                          />
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.matchedTrackId ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400 text-[11px] font-medium">
                              <Check className="w-3 h-3" /> Encontrada
                            </span>
                          ) : (
                            <span className="text-slate-500 text-[11px]">Nova faixa</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          <button
                            type="button"
                            onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                            aria-label="Remover linha"
                            className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#1f2533] bg-[#0e1118] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[#161b24] hover:bg-[#1f2636] border border-[#273044] text-xs font-medium text-slate-300 cursor-pointer"
          >
            Cancelar
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={rows.filter((r) => r.selected).length === 0}
              onClick={() => commitRows(false)}
              className="px-3.5 py-2 rounded-lg bg-[#18202e] hover:bg-[#222c3f] border border-[#2f3c55] text-xs font-semibold text-slate-100 disabled:opacity-40 cursor-pointer"
            >
              Carregar na Ordem Original
            </button>
            <button
              type="button"
              disabled={rows.filter((r) => r.selected).length === 0}
              onClick={() => commitRows(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Carregar Set Harmonizado
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
