import React, { useState } from 'react';
import {
  Camera,
  Cloud,
  CloudOff,
  Disc3,
  FolderArchive,
  HelpCircle,
  LogIn,
  LogOut,
  Menu,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { NotationMode, SetupProfile } from '../types';

interface TopBarProps {
  setupProfile: SetupProfile;
  onChangeSetupProfile: (profile: SetupProfile) => void;
  notation: NotationMode;
  onChangeNotation: (n: NotationMode) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  user: User | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenAiScan: () => void;
  onOpenHarmonizer: () => void;
  onOpenCuration: () => void;
  onOpenCreatorKit: () => void;
  onOpenVersions: () => void;
  onOpenHelp: () => void;
}

const NOTATIONS: Array<{ value: NotationMode; label: string; short: string; hint: string }> = [
  { value: 'openkey', label: 'Open Key', short: 'Open', hint: 'Traktor (1m, 1d)' },
  { value: 'camelot', label: 'Camelot', short: 'Cam', hint: 'rekordbox / Pioneer / Serato (8A, 8B)' },
  { value: 'musical', label: 'Musical', short: 'Mus', hint: 'Notas clássicas (Am, C)' },
];

const PROFILES: Array<{ value: SetupProfile; label: string; hint: string }> = [
  { value: 'traktor', label: 'Traktor', hint: 'Traktor Pro 4 · Open Key + Stems + Key Shift + .nml' },
  { value: 'rekordbox', label: 'rekordbox', hint: 'rekordbox / DDJ · Camelot + Hot Cues A–H + .xml' },
  { value: 'cdj', label: 'CDJ / XDJ', hint: 'Pioneer CDJ/XDJ (USB) · Camelot + Master Tempo (sem Stems/Key Shift)' },
];

export const TopBar: React.FC<TopBarProps> = ({
  setupProfile,
  onChangeSetupProfile,
  notation,
  onChangeNotation,
  soundEnabled,
  onToggleSound,
  user,
  cloudSyncStatus,
  onSignIn,
  onSignOut,
  onOpenAiScan,
  onOpenHarmonizer,
  onOpenCuration,
  onOpenCreatorKit,
  onOpenVersions,
  onOpenHelp,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const runAndClose = (fn: () => void) => {
    setMobileMenuOpen(false);
    fn();
  };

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

          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-400 via-cyan-400 to-indigo-500 flex items-center justify-center shadow-sm shadow-sky-500/20 shrink-0">
            <Disc3 className="w-4.5 h-4.5 text-slate-950" strokeWidth={2.3} />
          </div>
          <div className="leading-tight min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display font-bold text-sm tracking-tight text-slate-100 whitespace-nowrap">
                Harmonic Studio
              </h1>
              <span className="hidden 2xl:inline text-[11px] font-mono text-slate-400 whitespace-nowrap">
                Traktor · rekordbox · CDJ
              </span>
            </div>
          </div>
        </div>

        {/* Centro: Ferramentas principais (Desktop >= lg, compacto em 1280px e expandido em 2xl) */}
        <nav aria-label="Ferramentas do estúdio" className="hidden lg:flex items-center gap-1 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onOpenAiScan}
            className="inline-flex items-center gap-1 px-2 2xl:px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-300 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span>Ler Print</span>
            <span className="hidden 2xl:inline">(IA)</span>
          </button>
          <button
            type="button"
            onClick={onOpenHarmonizer}
            className="inline-flex items-center gap-1 px-2 2xl:px-2.5 py-1.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#262e3f] text-slate-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            Harmonizar
          </button>
          <button
            type="button"
            onClick={onOpenCuration}
            className="inline-flex items-center gap-1 px-2 2xl:px-2.5 py-1.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#262e3f] text-slate-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            Curadoria
          </button>
          <button
            type="button"
            onClick={onOpenCreatorKit}
            className="inline-flex items-center gap-1 px-2 2xl:px-2.5 py-1.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#262e3f] text-slate-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
            <span className="hidden 2xl:inline">Kit Criador</span>
            <span className="2xl:hidden">Kit</span>
          </button>
          <button
            type="button"
            onClick={onOpenVersions}
            className="inline-flex items-center gap-1 px-2 2xl:px-2.5 py-1.5 rounded-lg bg-[#161b24] hover:bg-[#1e2533] border border-[#262e3f] text-slate-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <FolderArchive className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden 2xl:inline">Versões & Nuvem</span>
            <span className="2xl:hidden">Versões</span>
          </button>
        </nav>

        {/* Direita: Perfil do Setup, Notação de Key, Áudio e Conta */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Perfil do Setup (Traktor / rekordbox / CDJ) */}
          <div
            className="hidden md:flex items-center bg-[#0b0d11] border border-[#232938] rounded-lg p-0.5"
            role="group"
            aria-label="Perfil do equipamento DJ"
          >
            {PROFILES.map((p) => (
              <button
                key={p.value}
                type="button"
                title={p.hint}
                aria-pressed={setupProfile === p.value}
                onClick={() => onChangeSetupProfile(p.value)}
                className={`px-1.5 2xl:px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  setupProfile === p.value
                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/35'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Notação de Key */}
          <div
            className="hidden lg:flex items-center bg-[#0b0d11] border border-[#232938] rounded-lg p-0.5"
            role="group"
            aria-label="Notação de tonalidade"
          >
            {NOTATIONS.map((n) => (
              <button
                key={n.value}
                type="button"
                title={n.hint}
                aria-pressed={notation === n.value}
                onClick={() => onChangeNotation(n.value)}
                className={`px-1.5 2xl:px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  notation === n.value
                    ? 'bg-[#1f2636] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="hidden 2xl:inline">{n.label}</span>
                <span className="2xl:hidden">{n.short}</span>
              </button>
            ))}
          </div>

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

            {/* Perfil do Equipamento */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Seu Equipamento / Software
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PROFILES.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => onChangeSetupProfile(p.value)}
                    className={`min-h-[44px] px-2 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      setupProfile === p.value
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'bg-[#141923] border-[#232b3b] text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Notação de Tonalidade */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Notação de Key (Tom)
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {NOTATIONS.map((n) => (
                  <button
                    key={n.value}
                    type="button"
                    onClick={() => onChangeNotation(n.value)}
                    className={`min-h-[44px] px-2 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      notation === n.value
                        ? 'bg-[#232c3f] border-sky-400/40 text-slate-100'
                        : 'bg-[#141923] border-[#232b3b] text-slate-400'
                    }`}
                  >
                    {n.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Ferramentas */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Ferramentas do Estúdio
              </div>
              <button
                type="button"
                onClick={() => runAndClose(onOpenAiScan)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-200 text-xs font-semibold flex items-center gap-2.5 cursor-pointer"
              >
                <Camera className="w-4 h-4 shrink-0" />
                Ler Print (IA)
              </button>
              <button
                type="button"
                onClick={() => runAndClose(onOpenHarmonizer)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#161b24] border border-[#262e3f] text-slate-100 text-xs font-medium flex items-center gap-2.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                Auto-Harmonizador
              </button>
              <button
                type="button"
                onClick={() => runAndClose(onOpenCuration)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#161b24] border border-[#262e3f] text-slate-100 text-xs font-medium flex items-center gap-2.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-amber-400 shrink-0" />
                Curadoria Anti-Repetição
              </button>
              <button
                type="button"
                onClick={() => runAndClose(onOpenCreatorKit)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#161b24] border border-[#262e3f] text-slate-100 text-xs font-medium flex items-center gap-2.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-violet-400 shrink-0" />
                Kit Criador
              </button>
              <button
                type="button"
                onClick={() => runAndClose(onOpenVersions)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#161b24] border border-[#262e3f] text-slate-100 text-xs font-medium flex items-center gap-2.5 cursor-pointer"
              >
                <FolderArchive className="w-4 h-4 text-cyan-400 shrink-0" />
                Versões & Nuvem
              </button>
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
