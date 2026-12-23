import React from 'react';
import { Headphones, HelpCircle, ListChecks, Rocket, X } from 'lucide-react';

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
      <div className="studio-surface rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1f2533] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Guia, Passo a Passo & Glossário DJ
              </h2>
              <p className="text-xs text-slate-400">
                Tudo o que você precisa fazer antes, durante e depois de montar sua Jornada Harmônica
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

        <div className="p-5 overflow-y-auto space-y-5 text-xs text-slate-300 leading-relaxed">
          {/* Passo a Passo: Antes, Durante e Depois */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Passo a Passo (Antes · Durante · Depois)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                  <ListChecks className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>1. Antes: Carregar</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Escolha seu setup na Biblioteca (<span className="text-slate-200">Traktor / rekordbox / CDJ</span>), a notação na Roda (<span className="text-slate-200">Open Key / Camelot</span>) e traga suas faixas com <span className="text-slate-200">Ler Print (IA)</span> ou <span className="text-slate-200">Importar do PC</span>.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                  <Headphones className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>2. Durante: Harmonizar</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Envie faixas com <span className="text-slate-200">Transferir p/ Jornada</span> (ou gere uma <span className="text-slate-200">Smartlist</span>), clique em <span className="text-slate-200">Harmonizar</span> escolhendo a Curva de Energia e teste os acordes em <span className="text-slate-200">Ouvir A+B</span>.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                  <Rocket className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>3. Depois: Exportar</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Salve checkpoints em <span className="text-slate-200">Gravar Versão</span>, use <span className="text-slate-200">Exportar Playlist</span> para salvar na <span className="text-slate-200">Nuvem</span> ou baixar no <span className="text-slate-200">PC</span> (.nml / .xml / .m3u8) e gere divulgação no <span className="text-slate-200">Release Toolkit</span>.
                </p>
              </div>
            </div>
          </div>

          {/* Guia do Estúdio */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Guia do Estúdio
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <h4 className="text-slate-100 font-semibold">Arquivos compatíveis</h4>
                <p className="text-[11px] text-slate-400">
                  Aceita <span className="font-mono text-sky-300">collection.nml</span> (Traktor),{' '}
                  <span className="font-mono text-sky-300">rekordbox.xml</span>,{' '}
                  <span className="font-mono text-sky-300">database.xml</span> (VirtualDJ),{' '}
                  <span className="font-mono text-sky-300">.m3u8</span> e <span className="font-mono text-sky-300">.csv</span>, lendo inclusive seus Hot Cues.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <h4 className="text-slate-100 font-semibold">Leitor de Print (IA)</h4>
                <p className="text-[11px] text-slate-400">
                  Pressione <span className="font-mono text-sky-300">Ctrl+V</span> com um print do Traktor, rekordbox, Serato, Spotify ou Beatport para extrair títulos, BPM e Key sem exportar arquivos.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <h4 className="text-slate-100 font-semibold">Prévia de Áudio, Tags & IA</h4>
                <p className="text-[11px] text-slate-400">
                  Vincule <span className="font-mono text-sky-300">.mp3, .wav, .flac, .m4a, .aiff ou .ogg</span>. O estúdio detecta <span className="text-slate-200">1º Kick, Drop, Mix-Out e Fim Mix</span> travados no seu <span className="text-slate-200">AutoGrid</span> (sem sobrescrever cues manuais) e oferece o botão <span className="text-violet-300">IA Subgênero</span> no deck.
                </p>
              </div>
            </div>
          </div>

          {/* Guia para Iniciantes & Bibliotecas Grandes (Traktor 3.000+ faixas) */}
          <div className="space-y-2.5 p-3.5 rounded-xl bg-sky-500/5 border border-sky-500/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                Fluxo Recomendado para Iniciantes &amp; Bibliotecas Grandes (3.000+ faixas)
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-200 border border-sky-500/30">
                Analise no Traktor antes
              </span>
            </div>

            <p className="text-[11px] text-slate-300">
              <strong>Preciso analisar no Traktor antes?</strong> Sim! Rode <span className="font-mono text-sky-200">Analyze (Async)</span> no Traktor antes de exportar o <span className="font-mono text-sky-200">.nml</span>. O Harmonic Studio preserva <span className="font-mono text-slate-200">AUDIO_ID</span>, <span className="font-mono text-slate-200">BITRATE</span>, <span className="font-mono text-slate-200">FLAGS</span> e <span className="font-mono text-slate-200">LOUDNESS</span> no round-trip para que suas faixas continuem marcadas como analisadas ao voltar para o Traktor.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="p-2.5 rounded-lg bg-[#0d1016] border border-[#1f2533]">
                <div className="text-[11px] font-semibold text-slate-100">1. Metadados (.nml / .xml)</div>
                <div className="text-[11px] font-mono text-sky-300 mt-0.5">150 a 1.000 faixas</div>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Aceita até a coleção inteira (3.000+). Para montar um set focado, uma playlist temática (150–400 faixas) é o ponto doce.
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0d1016] border border-[#1f2533]">
                <div className="text-[11px] font-semibold text-slate-100">2. Vincular Pasta (áudio real)</div>
                <div className="text-[11px] font-mono text-emerald-300 mt-0.5">15 a 80 faixas por vez</div>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  O cache local guarda até 250 análises. Vincule só o áudio da shortlist/setlist para manter o navegador leve e rápido.
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0d1016] border border-[#1f2533]">
                <div className="text-[11px] font-semibold text-slate-100">3. Setlist Final</div>
                <div className="text-[11px] font-mono text-amber-300 mt-0.5">10 a 30 faixas</div>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Ideal para 1h–2h30 de set: refine energia, revise os Hot Cues no deck e exporte limpo para o Traktor.
                </p>
              </div>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-300 list-decimal list-inside pt-0.5">
              <li><strong className="text-slate-100">No Traktor:</strong> analise as faixas e exporte em <span className="font-mono">.nml</span> (deixe <em>Copy tracks</em> desmarcado).</li>
              <li><strong className="text-slate-100">Importar:</strong> suba o <span className="font-mono">.nml</span> e clique em <em>Substituir exemplos</em> se quiser limpar a demo.</li>
              <li><strong className="text-slate-100">Roda Harmônica:</strong> filtre por BPM/Tom e envie candidatas para a Jornada (ou use <em>Smartlist</em>).</li>
              <li><strong className="text-slate-100">Vincular Pasta:</strong> selecione só as faixas da shortlist e vincule os arquivos locais para gerar waveform e Hot Cues.</li>
              <li><strong className="text-slate-100">Deck &amp; IA:</strong> ouça os cues <span className="font-mono">#1–#4</span> (<span className="font-mono">GRID</span> azul preserva seu AutoGrid) e teste <span className="text-violet-300">IA Subgênero</span> se quiser refinar vibe/vocal.</li>
              <li><strong className="text-slate-100">Voltar ao Traktor:</strong> exporte em <span className="font-mono">.nml</span> e use <em>Playlists → Import Playlist</em> (com cues sem colisão e metadados intactos).</li>
            </ol>
          </div>

          {/* Jornadas por Equipamento */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Qual jornada é a sua? (Traktor · rekordbox · CDJ/XDJ)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <h4 className="text-slate-100 font-semibold">Traktor Pro</h4>
                <p className="text-[11px] text-slate-400">
                  Usa <span className="text-slate-200">Open Key</span> (<span className="font-mono">1m/1d</span>), Cues numéricos (<span className="font-mono">HC 1–8</span>), <span className="text-slate-200">Stems</span> e <span className="text-slate-200">Transpose (±st)</span>. Importe <span className="font-mono text-sky-300">collection.nml</span> para reexportar em <span className="font-mono">.nml</span> preservando <span className="font-mono">AUDIO_ID</span>, <span className="font-mono">BITRATE</span> e <span className="font-mono">AutoGrid</span> (<span className="font-mono">HOTCUE=&quot;-1&quot;</span>).
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <h4 className="text-slate-100 font-semibold">rekordbox (6 / 7)</h4>
                <p className="text-[11px] text-slate-400">
                  Usa <span className="text-slate-200">Camelot</span> (<span className="font-mono">8A/8B</span>), Hot Cues <span className="font-mono">A–H</span>, Stems e Transpose. Exporte <span className="font-mono text-sky-300">rekordbox.xml</span> antes; na volta, ative a aba <em>rekordbox xml</em> nas Preferências e use <em>Importar Playlist</em>.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#0d1016] border border-[#1f2533] space-y-1">
                <h4 className="text-slate-100 font-semibold">CDJ / XDJ (Pendrive)</h4>
                <p className="text-[11px] text-slate-400">
                  Espelha o hardware: <span className="text-slate-200">Stems</span> e <span className="text-slate-200">Transpose</span> ficam bloqueados no Harmonizer. Exporte em <span className="font-mono text-sky-300">.xml</span>, importe no rekordbox e envie ao pendrive via <em>Sync Manager</em> (FAT32/exFAT).
                </p>
              </div>
            </div>
            <p className="text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
              <strong>Regra de ouro:</strong> se pretende reexportar o set para Traktor ou rekordbox/CDJ, importe primeiro seu <span className="font-mono">.nml</span> ou <span className="font-mono">.xml</span>. Áudios arrastados direto ou vindos de Print (IA) não expõem o caminho real da pasta no navegador (o rekordbox pedirá <em>Auto Relocate</em> e o <span className="font-mono">.nml</span> exige caminho real).
            </p>
          </div>

          {/* Mapa dos Botões do Estúdio */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Mapa dos Botões do Estúdio (o que cada botão faz)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { btn: 'Ler Print (IA)', desc: 'Cole (Ctrl+V) um print de playlist e a IA extrai faixas, artistas, BPM e Key automaticamente.' },
                { btn: 'Importar do PC', desc: 'Carrega coleções (.nml, .xml, .m3u8, .csv) ou áudios locais direto do computador.' },
                { btn: 'Smartlist', desc: 'Monta uma seleção equilibrada evitando repetir o mesmo artista ou tom em sequência.' },
                { btn: 'Transferir p/ Jornada', desc: 'Envia as faixas selecionadas (ou filtradas) da Biblioteca direto para a Jornada Harmônica.' },
                { btn: 'Harmonizar', desc: 'Otimiza a ordem das faixas pela roda harmônica e aplica a Curva de Energia escolhida.' },
                { btn: 'Gravar Versão / Versões Salvas', desc: 'Gravar Versão cria um checkpoint rápido; Versões Salvas permite comparar ou restaurar versões anteriores.' },
                { btn: 'Exportar Playlist (Nuvem / PC)', desc: 'Botão circular Nuvem sincroniza online com sua conta Google; botão Play PC exporta .nml, .xml, .m3u8, .csv ou roteiro.' },
                { btn: 'Release Toolkit', desc: 'Gera tracklist com timestamps (YouTube/Mixcloud), legenda Instagram, Cola de Cabine, Press Kit e cards PNG.' },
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
