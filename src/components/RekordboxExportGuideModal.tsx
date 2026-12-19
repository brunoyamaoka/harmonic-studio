import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Disc3, Usb, X } from 'lucide-react';
import type { SetupProfile } from '../types';

interface RekordboxExportGuideModalProps {
  isOpen: boolean;
  exportedCount: number;
  placeholderPathCount: number;
  setupProfile: SetupProfile;
  onClose: (dontShowAgain: boolean) => void;
}

export const RekordboxExportGuideModal: React.FC<RekordboxExportGuideModalProps> = ({
  isOpen,
  exportedCount,
  placeholderPathCount,
  setupProfile,
  onClose,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  if (!isOpen) return null;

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
                Como carregar sua playlist no rekordbox e no pendrive do CDJ/XDJ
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

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {placeholderPathCount > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>{placeholderPathCount} faixa(s)</strong> deste set vieram do Modo Demo ou de um print sem caminho local.
                Para que o rekordbox encontre seus MP3/WAV automaticamente sem pedir <em>Auto Relocate</em>, importe primeiro seu{' '}
                <span className="font-mono">rekordbox.xml</span> antes de montar o set.
              </div>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-100">
              <Disc3 className="w-4 h-4 text-sky-400" />
              Importando no rekordbox 6 ou 7 (3 passos)
            </div>
            <ol className="list-decimal list-inside space-y-2 text-slate-300 leading-relaxed">
              <li>
                Ative a aba XML (só precisa fazer 1 vez):{' '}
                <span className="font-mono text-sky-300">Preferências → Visualização → Layout → rekordbox xml</span>.
              </li>
              <li>
                Aponte o arquivo baixado:{' '}
                <span className="font-mono text-sky-300">Preferências → Avançado → Banco de Dados → rekordbox xml → Navegar</span>{' '}
                e selecione o <span className="font-mono text-slate-100">.xml</span> recém-baixado.
              </li>
              <li>
                Na barra lateral esquerda, clique em <strong className="text-slate-100">rekordbox xml</strong> (atualize com o ícone ↻), clique com o botão direito na playlist e escolha{' '}
                <strong className="text-emerald-300">Importar Playlist</strong>.
              </li>
            </ol>
          </div>

          <div className="p-3.5 rounded-xl bg-sky-500/5 border border-sky-500/20 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-sky-200">
              <Usb className="w-4 h-4 text-sky-400" />
              {setupProfile === 'cdj'
                ? 'Passo final para CDJ / XDJ (Pendrive USB):'
                : 'Vai tocar em CDJ / XDJ na cabine?'}
            </div>
            <p className="text-slate-300 leading-relaxed">
              Depois de importar a playlist, mude para o <strong className="text-slate-100">Modo Export</strong> do rekordbox, abra o{' '}
              <strong className="text-slate-100">Sync Manager</strong> (canto inferior esquerdo) e envie a playlist para o pendrive formatado em FAT32 / exFAT. Todos os Hot Cues (A–H), Loops, Cores e comentários com a próxima faixa vão junto para a tela do CDJ.
            </p>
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
