import React from 'react';
import { BookOpen, ChevronDown, ChevronUp, Compass, Headphones, Sparkles } from 'lucide-react';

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
      <div className="px-3 lg:px-4 pt-3">
        <div className="studio-surface rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300 min-w-0">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="truncate">
              <strong className="text-slate-100">Harmonic Studio</strong> — estúdio de preparação harmônica de sets para DJs iniciantes e experientes.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenHelp}
              className="text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap cursor-pointer"
            >
              Glossário DJ
            </button>
            <span className="text-slate-600">·</span>
            <button
              type="button"
              onClick={onToggle}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-slate-100 font-medium whitespace-nowrap cursor-pointer"
            >
              O que é e por que usar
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
              O que é o Harmonic Studio — e como ele te ajuda a tocar melhor
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
              Uma ferramenta de preparação de set pensada para complementar sua controladora e seu software de DJ
              (<span className="text-slate-100 font-medium">Traktor, rekordbox, VirtualDJ</span> e playlists comuns).
              Em vez de testar músicas no escuro na hora de tocar, você organiza a sequência antes, entende quais faixas combinam no tom
              (<span className="font-mono text-sky-300">Key</span>) e chega na cabine com um roteiro seguro para focar na pista.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenHelp}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161b24] hover:bg-[#1f2636] border border-[#273044] text-xs font-medium text-sky-300 whitespace-nowrap cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Guia e Glossário DJ
            </button>
            <button
              type="button"
              onClick={onToggle}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#11141b] hover:bg-[#1a202d] border border-[#232a3a] text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              Ocultar
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="p-3 rounded-lg bg-[#0d1016] border border-[#1e2534] flex items-start gap-2.5">
            <Compass className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">Transições sem choque de notas</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                A roda harmônica mostra em verde as músicas que casam perfeitamente no mesmo tom ou em tons vizinhos, deixando a mixagem musical e natural.
              </p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0d1016] border border-[#1e2534] flex items-start gap-2.5">
            <Headphones className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">Estude antes de subir na cabine</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Ouça a combinação de acordes A+B, teste seus próprios áudios com <span className="text-slate-300">Cue Points</span> (marcações) e acompanhe a curva de energia do set.
              </p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0d1016] border border-[#1e2534] flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">Menos ansiedade, mais criatividade</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Com o set estruturado e exportado direto para o seu programa de DJ, sobra cabeça livre para caprichar no EQ, efeitos e leitura da pista.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
