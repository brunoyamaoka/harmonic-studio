import React, { useRef, useState } from 'react';
import {
  Cloud,
  CloudUpload,
  Download,
  FolderArchive,
  LogIn,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CloudLibraryPack, SetVersion } from '../types';

interface VersionsCloudModalProps {
  isOpen: boolean;
  user: User | null;
  localVersions: SetVersion[];
  cloudVersions: SetVersion[];
  cloudPacks: CloudLibraryPack[];
  activeSetCount: number;
  currentLibraryCount: number;
  onClose: () => void;
  onSignIn: () => void;
  onSaveVersion: (name: string) => void;
  onRestoreVersion: (version: SetVersion) => void;
  onDeleteVersion: (version: SetVersion) => void;
  onUploadLibraryPack: (name: string) => void;
  onLoadCloudPack: (pack: CloudLibraryPack) => void;
  onDeleteCloudPack: (packId: string) => void;
  onExportBackupJSON: () => void;
  onImportBackupJSON: (file: File) => void;
  onResetDemo: () => void;
}

export const VersionsCloudModal: React.FC<VersionsCloudModalProps> = ({
  isOpen,
  user,
  localVersions,
  cloudVersions,
  cloudPacks,
  activeSetCount,
  currentLibraryCount,
  onClose,
  onSignIn,
  onSaveVersion,
  onRestoreVersion,
  onDeleteVersion,
  onUploadLibraryPack,
  onLoadCloudPack,
  onDeleteCloudPack,
  onExportBackupJSON,
  onImportBackupJSON,
  onResetDemo,
}) => {
  const [versionName, setVersionName] = useState('');
  const [packName, setPackName] = useState('');
  const jsonInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const allVersions = [...cloudVersions, ...localVersions];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="studio-surface rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderArchive className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Versões de Set, Pastas na Nuvem & Backups
              </h2>
              <p className="text-xs text-slate-400">
                Salve versões localmente ou sincronize seus sets e pastas entre dispositivos com o Google
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1e2533] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {!user ? (
            <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-400/30 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-100">Entre para ativar a Sincronização na Nuvem</div>
                <div className="text-[11px] text-slate-400">
                  Mantenha seu setlist ativo, versões salvas e pastas curadas acessíveis em qualquer computador.
                </div>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Entrar com Google
              </button>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-300">
                <Cloud className="w-4 h-4" />
                <span>
                  Nuvem conectada para <strong>{user.displayName || user.email}</strong>
                </span>
              </div>
              <span className="text-[11px] text-emerald-300/80 font-mono">
                {cloudVersions.length} sets · {cloudPacks.length} pastas
              </span>
            </div>
          )}

          {/* Versões do Setlist */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Versões Salvas ({allVersions.length})
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="Nome da versão (ex: Aquecimento Festa v2)"
                className="studio-input flex-1 px-3 py-2 rounded-lg text-xs"
              />
              <button
                type="button"
                disabled={activeSetCount === 0}
                onClick={() => {
                  onSaveVersion(versionName.trim() || `Versão ${new Date().toLocaleTimeString('pt-BR')}`);
                  setVersionName('');
                }}
                className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                Salvar Versão
              </button>
            </div>

            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {allVersions.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center bg-[#0d1016] rounded-xl border border-[#1f2533]">
                  Nenhuma versão salva ainda.
                </p>
              ) : (
                allVersions.map((v) => (
                  <div
                    key={`${v.source}_${v.id}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0d1016] border border-[#1f2533] text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-100 truncate">{v.name}</span>
                        <span
                          className={`text-[10px] font-mono ${
                            v.source === 'cloud' ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {v.source === 'cloud' ? 'NUVEM' : 'LOCAL'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {v.trackCount} faixas · {v.fluency}% fluidez · {v.targetBpm} BPM ·{' '}
                        {new Date(v.savedAt).toLocaleDateString('pt-BR')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreVersion(v);
                          onClose();
                        }}
                        className="px-2.5 py-1 rounded bg-[#18202e] hover:bg-[#243045] text-sky-300 font-medium cursor-pointer"
                      >
                        Carregar
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteVersion(v)}
                        aria-label={`Excluir ${v.name}`}
                        className="p-1.5 rounded text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Pastas na Nuvem */}
          {user && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Pastas Sincronizadas na Nuvem (até 250 faixas por pacote)
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  placeholder="Nome do pacote para a biblioteca filtrada atual"
                  className="studio-input flex-1 px-3 py-2 rounded-lg text-xs"
                />
                <button
                  type="button"
                  disabled={currentLibraryCount === 0}
                  onClick={() => {
                    onUploadLibraryPack(packName.trim() || `Pasta ${new Date().toLocaleDateString('pt-BR')}`);
                    setPackName('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  Enviar Pasta
                </button>
              </div>

              {cloudPacks.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {cloudPacks.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0d1016] border border-[#1f2533] text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">{p.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {p.trackCount} faixas · {p.sourceType.toUpperCase()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadCloudPack(p);
                            onClose();
                          }}
                          className="px-2.5 py-1 rounded bg-[#18202e] hover:bg-[#243045] text-emerald-300 font-medium cursor-pointer"
                        >
                          Importar
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCloudPack(p.id)}
                          aria-label={`Excluir pasta ${p.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Backup JSON & Reset */}
          <div className="pt-3 border-t border-[#1f2533] flex flex-wrap items-center justify-between gap-2">
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackupJSON(f);
                e.target.value = '';
              }}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportBackupJSON}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161b24] hover:bg-[#1f2636] border border-[#273044] text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar Backup JSON
              </button>
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161b24] hover:bg-[#1f2636] border border-[#273044] text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Restaurar JSON
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onResetDemo();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-300 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar Biblioteca Demo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
