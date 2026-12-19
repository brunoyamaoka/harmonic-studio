import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { CuePoint, Track } from '../types';
import { TRAKTOR_COLORS, formatDuration, normalizeKeyString } from '../lib/harmonicEngine';
import { parseDurationString } from '../lib/djParsers';

interface TrackEditModalProps {
  track: Track | null;
  setupProfile?: 'traktor' | 'rekordbox' | 'cdj';
  onClose: () => void;
  onSave: (updated: Track) => void;
  onDelete?: (trackId: string) => void;
}

export const TrackEditModal: React.FC<TrackEditModalProps> = ({
  track,
  setupProfile = 'traktor',
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [bpm, setBpm] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [energy, setEnergy] = useState(3);
  const [durStr, setDurStr] = useState('');
  const [color, setColor] = useState(0);
  const [genre, setGenre] = useState('');
  const [comment, setComment] = useState('');
  const [cues, setCues] = useState<CuePoint[]>([]);
  const [newCueName, setNewCueName] = useState('');
  const [newCueTime, setNewCueTime] = useState('');

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setArtist(track.artist);
    setBpm(track.bpm ? String(track.bpm) : '');
    setKeyInput(track.openKey || '');
    setEnergy(track.energy || 3);
    setDurStr(track.playtime ? formatDuration(track.playtime) : '');
    setColor(track.color || 0);
    setGenre(track.genre || '');
    setComment(track.comment || '');
    setCues(track.cues || []);
  }, [track]);

  if (!track) return null;

  const isPioneer = setupProfile === 'rekordbox' || setupProfile === 'cdj';

  const formatCueSlot = (hotcue: number | null) => {
    if (!hotcue) return isPioneer ? 'MEM' : '•';
    if (isPioneer && hotcue >= 1 && hotcue <= 8) return String.fromCharCode(64 + hotcue);
    return `#${hotcue}`;
  };

  const addCue = () => {
    const sec = parseDurationString(newCueTime);
    const numBpm = parseFloat(bpm) || track.bpm || 124;
    const beat = Math.round(sec * (numBpm / 60));
    const nextSlot = cues.length < 8 ? cues.length + 1 : null;
    const defaultName =
      isPioneer && nextSlot
        ? `Hot Cue ${String.fromCharCode(64 + nextSlot)}`
        : `Cue ${cues.length + 1}`;
    const next: CuePoint = {
      name: newCueName.trim() || defaultName,
      startMs: sec * 1000,
      typeLabel: 'Cue',
      hotcue: nextSlot,
      beat,
      bar: Math.floor(beat / 4) + 1,
    };
    setCues((prev) => [...prev, next].sort((a, b) => a.startMs - b.startMs));
    setNewCueName('');
    setNewCueTime('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBpm = parseFloat(bpm.replace(',', '.')) || 0;
    onSave({
      ...track,
      title: title.trim() || track.title,
      artist: artist.trim() || '—',
      bpm: Number(parsedBpm.toFixed(2)),
      openKey: normalizeKeyString(keyInput),
      energy: Math.min(5, Math.max(1, energy)),
      playtime: parseDurationString(durStr),
      color,
      genre: genre.trim(),
      comment: comment.trim(),
      cues,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="studio-surface rounded-2xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-100">
              Editar Faixa e Cue Points
            </h2>
            <p className="text-[11px] text-slate-500">
              {isPioneer ? '(Hot Cues A–H e Memory Cues para rekordbox / CDJ)' : '(pontos de marcação na música)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1e2533] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Título</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="studio-input w-full px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Artista</label>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="studio-input w-full px-3 py-2 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">BPM</label>
              <input
                type="number"
                step={0.01}
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                className="studio-input w-full px-2.5 py-2 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Key / Tom (8A, 1m, Am)</label>
              <input
                type="text"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="ex: 8A ou 1m"
                className="studio-input w-full px-2.5 py-2 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Energia (1–5)</label>
              <input
                type="number"
                min={1}
                max={5}
                value={energy}
                onChange={(e) => setEnergy(Math.min(5, Math.max(1, Number(e.target.value) || 3)))}
                className="studio-input w-full px-2.5 py-2 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Duração (m:ss)</label>
              <input
                type="text"
                value={durStr}
                onChange={(e) => setDurStr(e.target.value)}
                placeholder="5:30"
                className="studio-input w-full px-2.5 py-2 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Gênero</label>
              <input
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="studio-input w-full px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Cor Traktor / rekordbox</label>
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setColor(0)}
                  className={`px-2 py-1 rounded text-[10px] border cursor-pointer ${
                    color === 0
                      ? 'border-sky-400 text-sky-300 bg-sky-500/15'
                      : 'border-[#273044] text-slate-400'
                  }`}
                >
                  Auto
                </button>
                {Object.values(TRAKTOR_COLORS).map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setColor(c.code)}
                    title={c.name}
                    style={{ backgroundColor: c.hex }}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      color === c.code ? 'ring-2 ring-white scale-110' : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Comentário / Tags</label>
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="studio-input w-full px-3 py-2 rounded-lg"
            />
          </div>

          <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              {isPioneer ? 'Hot Cues / Memory Cues' : 'Cue Points'} ({cues.length}){' '}
              <span className="font-normal normal-case text-slate-500">(pontos de marcação na música)</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCueName}
                onChange={(e) => setNewCueName(e.target.value)}
                placeholder="Nome do Cue (ex: Drop 1)"
                className="studio-input flex-1 px-2.5 py-1.5 rounded text-xs"
              />
              <input
                type="text"
                value={newCueTime}
                onChange={(e) => setNewCueTime(e.target.value)}
                placeholder="1:32"
                className="studio-input w-20 px-2.5 py-1.5 rounded text-xs font-mono"
              />
              <button
                type="button"
                onClick={addCue}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-300 font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </button>
            </div>

            {cues.length > 0 && (
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {cues.map((c, idx) => (
                  <div
                    key={`${c.name}_${idx}`}
                    className="flex items-center justify-between px-2.5 py-1 rounded bg-[#141923] text-[11px]"
                  >
                    <span className="text-slate-200">
                      <span className="font-mono font-bold text-amber-400 mr-2">
                        {formatCueSlot(c.hotcue)}
                      </span>
                      {c.name}
                      {c.typeLabel === 'Loop' && (
                        <span className="ml-1.5 font-mono text-[10px] text-cyan-400">[Loop]</span>
                      )}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-400">
                        {formatDuration(c.startMs / 1000)} (Compasso {c.bar})
                      </span>
                      <button
                        type="button"
                        onClick={() => setCues((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remover cue ${c.name}`}
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#1f2533] bg-[#0e1118] flex items-center justify-between gap-2">
          <div>
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(track.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir faixa
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-[#161b24] border border-[#273044] text-xs font-medium text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Salvar Alterações
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
