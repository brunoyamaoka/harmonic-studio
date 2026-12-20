import React from 'react';
import { BookOpen, Compass } from 'lucide-react';

interface StudioIntroBannerProps {
  expanded?: boolean;
  onToggle?: () => void;
  onOpenHelp: () => void;
}

export const StudioIntroBanner: React.FC<StudioIntroBannerProps> = ({ onOpenHelp }) => {
  return (
    <div className="px-3 lg:px-3.5 pt-2.5">
      <div className="studio-surface rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-300 min-w-0">
          <Compass className="w-4 h-4 text-sky-400 shrink-0" />
          <span>Novo em mixagem harmônica ou acessando pela primeira vez?</span>
        </div>

        <button
          type="button"
          onClick={onOpenHelp}
          className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span>Leia o Guia Antes</span>
        </button>
      </div>
    </div>
  );
};
