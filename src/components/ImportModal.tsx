import React, { useEffect, useRef, useState } from 'react';
import { Camera, Disc3, FileAudio, FolderInput, Laptop, Upload, X } from 'lucide-react';
import type { SetupProfile } from '../types';

type ImportTab = 'rekordbox' | 'traktor' | 'audio';

interface ImportModalProps {
  isOpen: boolean;
  setupProfile: SetupProfile;
  hasDemoTracks: boolean;
  totalTrackCount: number;
  onClose: () => void;
  onImportFiles: (files: FileList | File[], replaceLibrary: boolean) => void;
  onOpenAiScan: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  setupProfile,
  hasDemoTracks,
  totalTrackCount,
  onClose,
  onImportFiles,
  onOpenAiScan,
}) => {
  const [tab, setTab] = useState<ImportTab>(setupProfile === 'traktor' ? 'traktor' : 'rekordbox');
  const [replaceLibrary, setReplaceLibrary] = useState<boolean>(hasDemoTracks);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTab(setupProfile === 'traktor' ? 'traktor' : 'rekordbox');
    setReplaceLibrary(hasDemoTracks);
  }, [isOpen, setupProfile, hasDemoTracks]);

  if (!isOpen) return null;

  const acceptByTab: Record<ImportTab, string> = {
    rekordbox: '.xml',
    traktor: '.nml,.xml',
    audio: '.m3u,.m3u8,.csv,.txt,.json,audio/*',
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onImportFiles(files, replaceLibrary);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="studio-surface rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FolderInput className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <h2 id="import-modal-title" className="text-base font-display font-semibold text-slate-100">
                Importar sua Biblioteca ou Áudio
              </h2>
              <p className="text-xs text-slate-400">
                Escolha o seu software de DJ para ver o passo a passo exato
              </p>
            </div>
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

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Abas por plataforma */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0b0d11] border border-[#1f2533]">
            <button
              type="button"
              onClick={() => setTab('rekordbox')}
              className={`min-h-[40px] px-2.5 py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                tab === 'rekordbox'
                  ? 'bg-sky-500/20 border border-sky-400/40 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Disc3 className="w-3.5 h-3.5 shrink-0" />
              <span>rekordbox / CDJ</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('traktor')}
              className={`min-h-[40px] px-2.5 py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                tab === 'traktor'
                  ? 'bg-sky-500/20 border border-sky-400/40 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Laptop className="w-3.5 h-3.5 shrink-0" />
              <span>Traktor Pro</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('audio')}
              className={`min-h-[40px] px-2.5 py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                tab === 'audio'
                  ? 'bg-sky-500/20 border border-sky-400/40 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileAudio className="w-3.5 h-3.5 shrink-0" />
              <span>Áudio / M3U / CSV</span>
            </button>
          </div>

          {/* Instruções por aba */}
          {tab === 'rekordbox' && (
            <div className="p-3.5 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-2">
              <div className="font-semibold text-slate-100">
                Como exportar sua coleção no rekordbox (6 ou 7):
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                <li>
                  No rekordbox, clique no menu superior{' '}
                  <span className="font-mono text-sky-300">Arquivo (File) → Exportar Coleção em formato xml</span>.
                </li>
                <li>
                  Salve o arquivo <span className="font-mono text-slate-100">rekordbox.xml</span> em qualquer pasta do computador.
                </li>
                <li>
                  Selecione ou solte esse arquivo <span className="font-mono text-slate-100">.xml</span> abaixo. Seus caminhos reais de áudio, BPM, Key (Camelot), cores, playlists e Hot Cues (A–H) serão preservados!
                </li>
              </ol>
              <p className="text-[11px] text-slate-400 pt-1">
                No perfil <strong className="text-slate-200">CDJ / XDJ</strong>, <em>Transpose</em> e <em>Stems</em> ficam desabilitados para espelhar o hardware na cabine.
              </p>
            </div>
          )}

          {tab === 'traktor' && (
            <div className="p-3.5 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-2">
              <div className="font-semibold text-slate-100">
                Onde encontrar o arquivo do Traktor Pro 4:
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                <li>
                  Abra a pasta{' '}
                  <span className="font-mono text-sky-300">Documentos / Native Instruments / Traktor 4.x /</span>.
                </li>
                <li>
                  Selecione <span className="font-mono text-slate-100">collection.nml</span> (ou qualquer playlist exportada em <span className="font-mono text-slate-100">.nml</span>).
                </li>
                <li>
                  O estúdio lê pastas, BPM, Open Key, cores, tags de Stems e todos os Cue Points automaticamente.
                </li>
              </ol>
            </div>
          )}

          {tab === 'audio' && (
            <div className="p-3.5 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-2">
              <div className="font-semibold text-slate-100">
                Áudio local, VirtualDJ, Serato, M3U8, CSV ou Backup:
              </div>
              <p className="text-slate-300 leading-relaxed">
                Envie arquivos de áudio (<span className="font-mono">.mp3, .wav, .flac, .m4a, .aiff, .ogg</span>) para leitura automática de tags, detecção de BPM (125–155 Psytrance) com offset do 1º beat, Key, Energia e Hot Cues — ou importe playlists <span className="font-mono">.m3u8</span>, planilhas <span className="font-mono">.csv</span>, <span className="font-mono">database.xml</span> do VirtualDJ e backups <span className="font-mono">.json</span>.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAiScan();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-300 font-medium cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Prefere enviar um print da tela do rekordbox/Traktor? Usar Ler Print (IA)
              </button>
            </div>
          )}

          {/* Opção de substituir exemplos / biblioteca atual */}
          {totalTrackCount > 0 && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/5 border border-amber-500/25 cursor-pointer">
              <input
                type="checkbox"
                checked={replaceLibrary}
                onChange={(e) => setReplaceLibrary(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-sky-400 shrink-0"
              />
              <div>
                <div className="font-semibold text-slate-100">
                  {hasDemoTracks
                    ? 'Substituir faixas de exemplo pela minha biblioteca'
                    : 'Substituir biblioteca atual (começar do zero com o arquivo importado)'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {replaceLibrary
                    ? 'As faixas atuais serão removidas e substituídas pelo novo arquivo.'
                    : 'As novas faixas serão somadas à sua biblioteca atual sem apagar o que já existe.'}
                </div>
              </div>
            </label>
          )}

          {/* Área de upload / drag-and-drop */}
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={acceptByTab[tab]}
            aria-label="Selecionar arquivo de biblioteca ou áudio"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
              dragging
                ? 'border-sky-400 bg-sky-500/10'
                : 'border-[#2c364b] bg-[#0e1118] hover:border-sky-400/60 hover:bg-[#121722]'
            }`}
          >
            <Upload className="w-7 h-7 text-sky-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-100">
              {tab === 'rekordbox'
                ? 'Clique ou solte seu rekordbox.xml aqui'
                : tab === 'traktor'
                  ? 'Clique ou solte seu collection.nml aqui'
                  : 'Clique ou solte seus arquivos de áudio, .m3u8, .csv ou .json'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              100% processado no seu navegador — seus arquivos nunca saem do computador
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
