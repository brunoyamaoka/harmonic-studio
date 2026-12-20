import React from 'react';
import { BookOpen, ChevronDown, ChevronUp, Compass, Headphones, ListChecks, Rocket } from 'lucide-react';

interface StudioIntroBannerProps {
  expanded: boolean;
  onToggle: () => void;
  onOpenHelp: () => void;
}

export const StudioIntroBanner: React.FC<StudioIntroBannerProps> = ({
  expanded,
  onToggle,
  onOpenHelp,
}) => {
  if (!expanded) {
    return (
      <div className="px-3 lg:px-4 pt-2.5">
        <div className="studio-surface rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300 min-w-0">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="truncate">
              Novo em mixagem harmônica ou acessando pela primeira vez?{' '}
              <strong className="text-sky-200">Leia o Guia Antes</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenHelp}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Leia o Guia Antes
            </button>
            <button
              type="button"
              onClick={onToggle}
              className="inline-flex items-center gap-1 h-7 px-2 rounded-md text-slate-400 hover:text-slate-100 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              Passo a passo
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="px-3 lg:px-4 pt-3">
      <div className="studio-surface rounded-xl p-4 lg:px-5 lg:py-4 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-3xl">
            <h2 className="font-display font-bold text-sm sm:text-base text-slate-100 tracking-tight">
              Como preparar seu set no Harmonic Studio (Antes, Durante e Depois)
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
              Siga estes 3 passos antes de subir na cabine com seu{' '}
              <span className="text-slate-100 font-medium">Traktor, rekordbox ou CDJ/XDJ</span>. Quando já estiver familiarizado, você pode ocultar este painel.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggle}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#11141b] hover:bg-[#1a202d] border border-[#232a3a] text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              Ocultar guia rápido
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-lg bg-[#0d1016] border border-[#1e2534] flex items-start gap-2.5">
            <ListChecks className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">1. Antes: Carregar & Configurar</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Escolha seu perfil no topo (<span className="text-slate-300">Traktor / rekordbox / CDJ</span>) e carregue suas faixas via <span className="text-slate-300">Importar</span> ou <span className="text-slate-300">Ler Print (IA)</span> na Biblioteca.
              </p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0d1016] border border-[#1e2534] flex items-start gap-2.5">
            <Headphones className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">2. Durante: Harmonizar & Testar</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Adicione faixas verdes pela Roda Harmônica, use <span className="text-slate-300">Harmonizar</span> com a <span className="text-slate-300">Curva de Energia</span> desejada e ouça os acordes em <span className="text-slate-300">Ouvir A+B</span>.
              </p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0d1016] border border-[#1e2534] flex items-start gap-2.5">
            <Rocket className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">3. Depois: Exportar & Compartilhar</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                No Setlist, clique em <span className="text-slate-300">Exportar</span> (NML, XML ou M3U8) para levar ao seu software de DJ, salve <span className="text-slate-300">Versões</span> ou gere seu <span className="text-slate-300">Kit</span>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenHelp}
            className="p-3 rounded-lg bg-sky-500/12 hover:bg-sky-500/20 border border-sky-400/40 flex items-start gap-2.5 text-left transition-colors cursor-pointer group"
          >
            <BookOpen className="w-4 h-4 text-sky-300 shrink-0 mt-0.5 group-hover:scale-105 transition-transform" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                Guia do Estúdio & Glossário DJ
              </div>
              <p className="text-[11px] text-sky-100/80 leading-relaxed">
                Novo em mixagem harmônica? Clique aqui para aprender Open Key, Camelot, energia e dicas de transição.
              </p>
            </div>
          </button>
        </div>
      </div>
    </section>
  );
};
