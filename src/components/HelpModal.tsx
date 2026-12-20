import React from 'react';
import { HelpCircle, X } from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DJ_GLOSSARY = [
  {
    term: 'Key (Tonalidade)',
    desc: 'A nota/escala musical da faixa. Misturar faixas com Keys compatíveis (mesmo número ou ±1 na roda) evita desafinação durante a transição.',
  },
  {
    term: 'Open Key / Camelot',
    desc: 'Códigos usados no Traktor (1m, 1d) e rekordbox/Serato (8A, 8B) para facilitar a mixagem harmônica sem precisar saber teoria musical avançada.',
  },
  {
    term: 'BPM & Target BPM (Andamento alvo)',
    desc: 'Batidas por minuto da música. O Target BPM simula a velocidade em que você pretende tocar o set.',
  },
  {
    term: 'Pitch & Key Lock (Velocidade e trava de tom)',
    desc: 'Pitch altera a velocidade da música na controladora. Com o Key Lock ligado, a música acelera ou desacelera sem mudar o tom original.',
  },
  {
    term: 'Hot Cues / Cue Points (Pontos de marcação)',
    desc: 'Marcadores salvos na faixa (ex: início da batida, Drop, saída) para pular instantaneamente para o ponto certo na mixagem.',
  },
  {
    term: 'Stems (Canais separados)',
    desc: 'Faixas divididas em voz, bateria, baixo e melodia — ótimo para tirar o vocal da música que está saindo e evitar choque.',
  },
  {
    term: 'EQ — Low / Mid / High (Equalizador)',
    desc: 'Botões de Grave, Médio e Agudo no mixer. Trocar o grave (Low) na virada da frase mantém a batida limpa e forte.',
  },
  {
    term: 'Key Shift / Transpose (Ajuste de semitons)',
    desc: 'Sobe ou desce o tom da música em semitons (±1 st) para salvar uma transição que daria choque harmônico.',
  },
];

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="studio-surface rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Guia do Estúdio & Glossário DJ
              </h2>
              <p className="text-xs text-slate-400">
                Como usar o Harmonic Studio junto com sua controladora e softwares de DJ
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

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-300 leading-relaxed">
          <div className="p-3.5 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1.5">
            <h3 className="text-slate-100 font-semibold">1. Importe sua biblioteca de qualquer programa</h3>
            <p>
              Arraste ou importe <span className="font-mono text-sky-300">collection.nml</span> (Traktor Pro 4),{' '}
              <span className="font-mono text-sky-300">rekordbox.xml</span>,{' '}
              <span className="font-mono text-sky-300">database.xml</span> (VirtualDJ),{' '}
              <span className="font-mono text-sky-300">.m3u8</span> ou{' '}
              <span className="font-mono text-sky-300">.csv</span> direto na Biblioteca. Quando terminar o set, exporte para Traktor (.nml com cores e notas no campo COMMENT) ou rekordbox (.xml com Hot Cues e Tonality).
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1.5">
            <h3 className="text-slate-100 font-semibold">2. Leitor de Print por IA (sem precisar exportar nada)</h3>
            <p>
              Abra <strong>Ler Print (IA)</strong> e pressione <span className="font-mono text-sky-300">Ctrl+V</span> com um print de qualquer playlist (Traktor, rekordbox, Serato, Spotify ou Beatport). A IA lê títulos, artistas, BPM e Key automaticamente para você testar a ordem harmônica.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1.5">
            <h3 className="text-slate-100 font-semibold">3. Prévia de Áudio Local & Cue Points</h3>
            <p>
              Arraste seus arquivos <span className="font-mono text-sky-300">.mp3, .wav, .flac ou .m4a</span> na Biblioteca (ou clique no ícone de áudio da faixa) para ver a forma de onda, pular direto nos Cue Points importados e ouvir no BPM alvo do seu set.
            </p>
          </div>

          {/* Mapa dos Botões do Estúdio */}
          <div className="space-y-2 pt-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Mapa dos Botões do Estúdio (o que cada botão faz)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { btn: 'Ler Print (IA)', desc: 'Cole (Ctrl+V) um print de playlist (Traktor, rekordbox, Spotify, Beatport) e a IA extrai faixas, BPM e Key.' },
                { btn: 'Importar do PC', desc: 'Carrega arquivos .nml, .xml, .m3u8, .csv ou áudios (.mp3, .wav, .flac) direto do seu computador.' },
                { btn: 'Smartlist', desc: 'Gera automaticamente uma lista equilibrada evitando repetir o mesmo artista ou tom em sequência.' },
                { btn: 'Harmonizar', desc: 'Reordena seu setlist pela compatibilidade harmônica e aplica a Curva de Energia escolhida (Pico, Ondas, Warm-up, etc.).' },
                { btn: 'Salvar / Nuvem', desc: 'Salvar cria um checkpoint local rápido; Nuvem abre o histórico de versões e sincronização online com sua conta Google.' },
                { btn: 'Exportar', desc: 'Envia o set pronto para o PC em .nml (Traktor), .xml (rekordbox), .m3u8, .csv ou roteiro de texto.' },
                { btn: 'Release Toolkit', desc: 'Gera tracklists com timestamps (YouTube/Mixcloud), legenda Instagram, Cola de Cabine, Press Kit e cards PNG.' },
                { btn: 'Key Shift / Ouvir A+B', desc: 'Key Shift ajusta o tom (± semitons) em softwares compatíveis; Ouvir A+B toca os acordes de duas faixas juntas.' },
              ].map((item) => (
                <div
                  key={item.btn}
                  className="p-2.5 rounded-lg bg-[#0d1016] border border-[#1f2533] space-y-0.5"
                >
                  <div className="font-semibold text-sky-200 text-[11px]">{item.btn}</div>
                  <p className="text-[11px] text-slate-400 leading-snug">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Glossário para Iniciantes */}
          <div className="space-y-2 pt-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Glossário Rápido (termos em inglês usados nos equipamentos)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DJ_GLOSSARY.map((item) => (
                <div
                  key={item.term}
                  className="p-2.5 rounded-lg bg-[#0d1016] border border-[#1f2533] space-y-0.5"
                >
                  <div className="font-semibold text-slate-100 text-[11px]">{item.term}</div>
                  <p className="text-[11px] text-slate-400 leading-snug">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
