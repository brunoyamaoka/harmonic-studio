import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  Disc3,
  HelpCircle,
  LogIn,
  LogOut,
  Menu,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';

interface TopBarProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  user: User | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenVersions: () => void;
  onOpenHelp: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  soundEnabled,
  onToggleSound,
  user,
  cloudSyncStatus,
  onSignIn,
  onSignOut,
  onOpenVersions,
  onOpenHelp,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 min-h-[56px] bg-[#0e1118]/95 backdrop-blur-md border-b border-[#1f2533] px-2.5 sm:px-4 flex items-center justify-between gap-2 lg:gap-3">
        {/* Esquerda: Menu Mobile + Marca */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menu de ferramentas"
            aria-expanded={mobileMenuOpen}
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#262e3f] text-slate-200 cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-400 via-cyan-400 to-indigo-500 flex items-center justify-center shadow-sm shadow-sky-500/20 shrink-0">
            <Disc3 className="w-5 h-5 text-slate-950" strokeWidth={2.3} />
          </div>
          <div className="leading-tight min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-100 whitespace-nowrap">
                Harmonic Studio
              </h1>
              <span className="hidden 2xl:inline text-[11px] font-mono text-slate-400 whitespace-nowrap">
                Traktor · rekordbox · CDJ
              </span>
            </div>
          </div>
        </div>

        {/* Direita: Áudio, Conta e Guia */}
        <div className="flex items-center gap-1.5 shrink-0">

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Silenciar sintetizador de acordes' : 'Ativar sintetizador de acordes'}
            aria-label={soundEnabled ? 'Silenciar sintetizador de acordes' : 'Ativar sintetizador de acordes'}
            className={`hidden sm:inline-flex items-center justify-center p-1.5 rounded-lg border transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-[#161b24] border-[#262e3f] text-sky-300 hover:bg-[#1e2533]'
                : 'bg-[#11141b] border-[#202634] text-slate-500 hover:text-slate-300'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenVersions}
                title={`Sincronização na nuvem: ${cloudSyncStatus === 'synced' ? 'salvo' : cloudSyncStatus === 'syncing' ? 'salvando...' : cloudSyncStatus === 'error' ? 'erro' : 'pronto'}`}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-medium whitespace-nowrap cursor-pointer hover:bg-emerald-500/20 transition-colors"
              >
                {cloudSyncStatus === 'error' ? (
                  <CloudOff className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
                <span className="hidden 2xl:inline max-w-[90px] truncate">
                  {user.displayName?.split(' ')[0] || 'Na nuvem'}
                </span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                title="Sair da conta"
                aria-label="Sair da conta"
                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#262e3f] text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              title="Salvar na Nuvem com Google"
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Salvar</span>
              <span className="hidden 2xl:inline">na Nuvem</span>
              <span className="sm:hidden">Nuvem</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenHelp}
            title="Guia do Estúdio e Glossário DJ"
            aria-label="Guia do Estúdio e Glossário DJ"
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#262e3f] text-slate-400 hover:text-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Gaveta Mobile (< lg) com todas as ferramentas, Perfil DJ e Notação */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            aria-label="Menu do estúdio"
            className="relative z-10 w-[min(320px,86vw)] bg-[#0e1118] border-r border-[#1f2533] h-full overflow-y-auto p-4 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#1f2533]">
              <div className="flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-sky-400" />
                <span className="font-display font-bold text-sm text-slate-100">Ferramentas & Setup</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#161b24] border border-[#262e3f] text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Áudio */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Áudio do Estúdio
              </div>
              <button
                type="button"
                onClick={onToggleSound}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141923] border border-[#232b3b] text-slate-200 text-xs font-medium flex items-center gap-2.5 cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4 text-sky-300" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
                {soundEnabled ? 'Som de acordes: LIGADO' : 'Som de acordes: DESLIGADO'}
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
