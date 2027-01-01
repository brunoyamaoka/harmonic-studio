import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Disc3, ExternalLink, Usb, X, Zap } from 'lucide-react';
import type { SetupProfile } from '../types';

export interface IncompatibleFormatWarning {
  title: string;
  ext: string;
}

interface RekordboxExportGuideModalProps {
  isOpen: boolean;
  exportedCount: number;
  placeholderPathCount: number;
  incompatibleFormats?: IncompatibleFormatWarning[];
  stemCount?: number;
  setupProfile: SetupProfile;
  onClose: (dontShowAgain: boolean) => void;
}

export const RekordboxExportGuideModal: React.FC<RekordboxExportGuideModalProps> = ({
  isOpen,
  exportedCount,
  placeholderPathCount,
  incompatibleFormats = [],
  stemCount = 0,
  setupProfile,
  onClose,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  if (!isOpen) return null;

  const hasAnyWarning = placeholderPathCount > 0 || incompatibleFormats.length > 0 || stemCount > 0;
  const uniqueExts = Array.from(new Set(incompatibleFormats.map((f) => f.ext.toUpperCase())));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rb-export-guide-title"
    >
      <div className="studio-surface rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h2 id="rb-export-guide-title" className="text-base font-display font-semibold text-slate-100">
                rekordbox .xml exportado ({exportedCount} faixas)
              </h2>
              <p className="text-xs text-slate-400">
                Checklist CDJ/Pendrive e como importar no rekordbox ou rbxport
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1e2533] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
          {/* Checklist de compatibilidade CDJ / Pendrive */}
          <div
            className={`p-3 rounded-xl border space-y-2 ${
              hasAnyWarning
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-100'
                : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-100'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {hasAnyWarning ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              Checklist de Compatibilidade CDJ / Pendrive
            </div>

            {!hasAnyWarning ? (
              <p className="text-emerald-200/90 leading-relaxed">
                Nenhum alerta encontrado: todas as {exportedCount} faixas têm caminho local e formatos seguros para CDJ/XDJ.
              </p>
            ) : (
              <ul className="space-y-1.5 leading-relaxed text-amber-100/95">
                {placeholderPathCount > 0 && (
                  <li>
                    • <strong>{placeholderPathCount} faixa(s) sem caminho local</strong> (Modo Demo ou print): importe primeiro seu{' '}
                    <span className="font-mono">rekordbox.xml</span> para evitar erro de <em>Auto Relocate</em>.
                  </li>
                )}
                {incompatibleFormats.length > 0 && (
                  <li>
                    • <strong>{incompatibleFormats.length} faixa(s) em {uniqueExts.join(', ')}</strong>: CDJs mais antigos podem não tocar esses formatos. Converta para{' '}
                    <span className="font-mono">WAV / AIFF / MP3</span> (ou ative <strong>Max Compatibility</strong> no rbxport).
                    {incompatibleFormats.length <= 3 && (
                      <div className="text-[11px] text-amber-200/80 mt-0.5 pl-3 truncate">
                        {incompatibleFormats.map((f) => `${f.title} (.${f.ext})`).join(' · ')}
                      </div>
                    )}
                  </li>
                )}
                {stemCount > 0 && (
                  <li>
                    • <strong>{stemCount} faixa(s) Stem (.stem.mp4)</strong>: arquivos Stem do Traktor não são suportados em CDJs/XDJs standalone. Use a versão estéreo (WAV/AIFF/MP3).
                  </li>
                )}
              </ul>
            )}
          </div>

          {/* Fluxo rápido alternativo via rbxport */}
          <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-indigo-200">
                <Zap className="w-4 h-4 text-indigo-400 shrink-0" />
                Atalho rápido para pendrive: rbxport (grátis)
              </div>
              <a
                href="https://rbxport.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-300 hover:text-indigo-200 underline underline-offset-2 shrink-0"
              >
                rbxport.com
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-slate-300 leading-relaxed">
              Se você só quer montar o pendrive sem abrir o rekordbox pesado, o{' '}
              <strong className="text-slate-100">rbxport</strong> (Mac, Windows e Linux) importa o mesmo{' '}
              <span className="font-mono text-slate-100">.xml</span>, grava em <strong className="text-slate-100">múltiplos pendrives</strong> de uma vez, oferece{' '}
              <strong className="text-indigo-200">Max Compatibility</strong> (converte FLAC/M4A para WAV no USB) e exporta{' '}
              <strong className="text-slate-100">OneLibrary + Device Library</strong> para funcionar em CDJs novos e antigos.
            </p>
          </div>

          {/* Fluxo tradicional rekordbox */}
          <div className="p-3.5 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-100">
              <Disc3 className="w-4 h-4 text-sky-400" />
              Ou importar no rekordbox 6 / 7 (3 passos)
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
              <li>
                Ative a aba XML (só 1 vez):{' '}
                <span className="font-mono text-sky-300">Preferências → Visualização → Layout → rekordbox xml</span>.
              </li>
              <li>
                Aponte o arquivo:{' '}
                <span className="font-mono text-sky-300">Preferências → Avançado → Banco de Dados → rekordbox xml → Navegar</span>.
              </li>
              <li>
                Na barra esquerda, clique em <strong className="text-slate-100">rekordbox xml</strong> (ícone ↻), clique com o botão direito na playlist e escolha{' '}
                <strong className="text-emerald-300">Importar Playlist</strong>.
              </li>
            </ol>
          </div>

          <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20 flex items-start gap-2 text-slate-300 leading-relaxed">
            <Usb className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-sky-200">
                {setupProfile === 'cdj' ? 'Pendrive para CDJ / XDJ: ' : 'Dica de cabine: '}
              </strong>
              formate em <span className="font-mono text-slate-100">FAT32 / exFAT</span> e leve sempre um pendrive reserva. Hot Cues (A–H), Loops, Cores e comentários com a próxima faixa vão junto no export.
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#1f2533] bg-[#0e1118] flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="w-4 h-4 accent-sky-400"
            />
            Não mostrar este guia novamente
          </label>
          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};

