import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Disc3,
  HelpCircle,
  LogOut,
  Menu,
  Package,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { NotationMode, SetupProfile } from '../types';

interface TopBarProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  setupProfile: SetupProfile;
  onChangeSetupProfile: (profile: SetupProfile) => void;
  notation: NotationMode;
  onChangeNotation: (notation: NotationMode) => void;
  onOpenImport: () => void;
  onOpenHarmonizer: () => void;
  onOpenCuration: () => void;
  onOpenCreatorKit: () => void;
  user: User | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onSignOut: () => void;
  onOpenVersions: () => void;
  onOpenHelp: () => void;
}

const SETUP_PROFILES: { id: SetupProfile; label: string; hint: string }[] = [
  { id: 'traktor', label: 'Traktor', hint: 'Open Key · .nml' },
  { id: 'rekordbox', label: 'rekordbox', hint: 'Camelot · .xml' },
  { id: 'cdj', label: 'CDJ / XDJ', hint: 'USB · A–H' },
];

const NOTATIONS: { id: NotationMode; label: string }[] = [
  { id: 'openkey', label: 'Open Key' },
  { id: 'camelot', label: 'Camelot' },
  { id: 'musical', label: 'Musical' },
];

export const TopBar: React.FC<TopBarProps> = ({
  soundEnabled,
  onToggleSound,
  setupProfile,
  onChangeSetupProfile,
  notation,
  onChangeNotation,
  onOpenImport,
  onOpenHarmonizer,
  onOpenCuration,
  onOpenCreatorKit,
  user,
  cloudSyncStatus,
  onSignOut,
  onOpenVersions,
  onOpenHelp,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const runAndClose = (fn: () => void) => {
    setMobileMenuOpen(false);
    fn();
  };

  const syncLabel =
    cloudSyncStatus === 'synced'
      ? 'Salvo na nuvem'
      : cloudSyncStatus === 'syncing'
        ? 'Salvando...'
        : cloudSyncStatus === 'error'
          ? 'Erro ao sincronizar'
          : 'Pronto para sincronizar';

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

        {/* Direita: Áudio, Status Nuvem (se conectado) e Guia */}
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

          {user && (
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

      {/* Gaveta Mobile (< lg) com ferramentas, Perfil DJ, Notação e Nuvem */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de ferramentas e setup"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[min(320px,86vw)] bg-[#0e1118] border-r border-[#1f2533] h-full overflow-y-auto p-4 flex flex-col gap-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#1f2533]">
              <div className="flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-sky-400" />
                <span className="font-display font-bold text-sm text-slate-100">Ferramentas & Setup</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#262e3f] text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Ferramentas rápidas */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Ferramentas
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => runAndClose(onOpenImport)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141923] hover:bg-[#1b2230] border border-[#232b3b] text-slate-100 text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 text-sky-400 shrink-0" />
                  Importar Biblioteca
                </button>
                <button
                  type="button"
                  onClick={() => runAndClose(onOpenHarmonizer)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141923] hover:bg-[#1b2230] border border-[#232b3b] text-slate-100 text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <Wand2 className="w-4 h-4 text-indigo-400 shrink-0" />
                  Harmonizador de Set
                </button>
                <button
                  type="button"
                  onClick={() => runAndClose(onOpenCuration)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141923] hover:bg-[#1b2230] border border-[#232b3b] text-slate-100 text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  Curadoria
                </button>
                <button
                  type="button"
                  onClick={() => runAndClose(onOpenCreatorKit)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141923] hover:bg-[#1b2230] border border-[#232b3b] text-slate-100 text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                  Release Kit
                </button>
              </div>
            </div>

            {/* Perfil DJ */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Perfil DJ
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SETUP_PROFILES.map((profile) => {
                  const active = setupProfile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => onChangeSetupProfile(profile.id)}
                      className={`min-h-[44px] px-2 py-2 rounded-xl border text-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                          : 'bg-[#141923] border-[#232b3b] text-slate-300 hover:bg-[#1b2230]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight">{profile.label}</div>
                      <div className="text-[9px] text-slate-400 leading-tight mt-0.5">{profile.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notação harmônica */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Notação de Tom
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {NOTATIONS.map((mode) => {
                  const active = notation === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChangeNotation(mode.id)}
                      className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-500/20 border-indigo-400/45 text-indigo-200'
                          : 'bg-[#141923] border-[#232b3b] text-slate-300 hover:bg-[#1b2230]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Áudio */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Áudio do Estúdio
              </div>
              <button
                type="button"
                onClick={onToggleSound}
                className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors ${
                  soundEnabled
                    ? 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                    : 'bg-[#141923] border-[#232b3b] text-slate-300 hover:bg-[#1b2230]'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4 text-sky-300" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
                {soundEnabled ? 'Som de acordes: LIGADO' : 'Som de acordes: DESLIGADO'}
              </button>
            </div>

            {/* Nuvem & Ajuda */}
            <div className="mt-auto pt-3 border-t border-[#1f2533] space-y-1.5">
              <button
                type="button"
                onClick={() => runAndClose(onOpenVersions)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141923] hover:bg-[#1b2230] border border-[#232b3b] text-slate-200 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  {cloudSyncStatus === 'error' ? (
                    <CloudOff className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  Versões & Nuvem
                </span>
                {user && (
                  <span className="text-[10px] text-slate-400 truncate max-w-[110px]">
                    {syncLabel}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => runAndClose(onOpenHelp)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141923] hover:bg-[#1b2230] border border-[#232b3b] text-slate-200 text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
                Guia & Glossário DJ
              </button>

              {user && (
                <button
                  type="button"
                  onClick={() => runAndClose(onSignOut)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141923] hover:bg-rose-500/15 border border-[#232b3b] hover:border-rose-500/35 text-slate-300 hover:text-rose-200 text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  Sair ({user.displayName?.split(' ')[0] || 'conta'})
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};

