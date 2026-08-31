import { useEffect, useState, type JSX } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  buscarHistorico,
  buscarSalasAtivas,
  type ParticipacaoNoHistorico,
  type PessoaAoVivo,
  type ReuniaoNoHistorico,
  type SalaAoVivo,
} from './api';

const INTERVALO_MS = 5000;

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function dataEHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function Indicador({
  nome,
  rotulo,
  ativo,
  simbolo,
}: {
  nome: string;
  rotulo: string;
  ativo: boolean;
  simbolo: string;
}): JSX.Element {
  return (
    <span
      aria-label={`${nome}: ${rotulo}`}
      className={ativo ? 'text-[#81c995]' : 'text-[#5f6368]'}
    >
      {simbolo}
    </span>
  );
}

function NomeComOrigem({ pessoa }: { pessoa: { nome: string; convidado: boolean } }): JSX.Element {
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-[#e8eaed]">{pessoa.nome}</span>
      {pessoa.convidado && (
        <span
          title="convidado — nome não verificado"
          className="rounded bg-[#5f4b1f] px-1.5 text-[10px] font-medium text-[#fdd663]"
        >
          convidado
        </span>
      )}
    </span>
  );
}

function LinhaAoVivo({ pessoa }: { pessoa: PessoaAoVivo }): JSX.Element {
  return (
    <li className="flex items-center justify-between py-1.5">
      <NomeComOrigem pessoa={pessoa} />
      <span className="flex gap-2.5 text-sm">
        <Indicador
          nome={pessoa.nome}
          rotulo={pessoa.camera ? 'câmera ligada' : 'câmera desligada'}
          ativo={pessoa.camera}
          simbolo="📹"
        />
        <Indicador
          nome={pessoa.nome}
          rotulo={pessoa.microfone ? 'microfone aberto' : 'microfone mudo'}
          ativo={pessoa.microfone}
          simbolo="🎤"
        />
        <Indicador
          nome={pessoa.nome}
          rotulo={pessoa.tela ? 'compartilhando tela' : 'sem compartilhar tela'}
          ativo={pessoa.tela}
          simbolo="🖥"
        />
      </span>
    </li>
  );
}

function LinhaDoHistorico({ p }: { p: ParticipacaoNoHistorico }): JSX.Element {
  return (
    <li className="flex items-center justify-between py-1.5 text-sm">
      <NomeComOrigem pessoa={p} />
      <span className="flex items-center gap-2 text-[#9aa0a6]">
        <span>
          {hora(p.entrou)}–{p.saiu ? hora(p.saiu) : '…'}
        </span>
        {p.duracaoMinutos !== null && <span>{`${p.duracaoMinutos} min`}</span>}
        {p.fechamento === 'RECONCILED' && (
          <span
            title="saída inferida — o evento de saída nunca chegou"
            className="rounded bg-[#3c4043] px-1.5 text-[10px] text-[#9aa0a6]"
          >
            inferido
          </span>
        )}
      </span>
    </li>
  );
}

function CardDaSala({
  sala,
  onObservar,
}: {
  sala: SalaAoVivo;
  onObservar: (slug: string) => void;
}): JSX.Element {
  return (
    <article className="rounded-xl border border-[#3c4043] bg-[#2a2b2e] p-5">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="flex items-center gap-2 font-mono text-[#e8eaed]">
          <span className="inline-block h-2 w-2 rounded-full bg-[#81c995]" aria-hidden="true" />
          {sala.nome}
        </h3>
        <div className="flex items-center gap-3">
          <span className="flex gap-2 text-sm text-[#9aa0a6]">
            <span>{`${sala.participantes} ${sala.participantes === 1 ? 'pessoa' : 'pessoas'}`}</span>
            {sala.observadores > 0 && (
              <span className="text-[#fdd663]" title="admins observando em silêncio">
                {`👁 ${sala.observadores}`}
              </span>
            )}
            <span>desde {hora(sala.desde)}</span>
          </span>
          <button
            type="button"
            onClick={() => onObservar(sala.nome)}
            className="shrink-0 rounded-full bg-[#3c4043] px-3 py-1.5 text-xs font-medium text-[#e8eaed] transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
          >
            Assistir em silêncio
          </button>
        </div>
      </header>
      <ul className="divide-y divide-[#3c4043]">
        {sala.pessoas.map((p) => (
          <LinhaAoVivo key={p.identity} pessoa={p} />
        ))}
      </ul>
    </article>
  );
}

function CardDoHistorico({ reuniao }: { reuniao: ReuniaoNoHistorico }): JSX.Element {
  return (
    <article className="rounded-xl border border-[#3c4043] bg-[#2a2b2e] p-5">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="font-mono text-[#e8eaed]">{reuniao.sala}</h3>
        <span className="flex gap-2 text-sm text-[#9aa0a6]">
          <span>{dataEHora(reuniao.inicio)}</span>
          {reuniao.duracaoMinutos !== null && <span>{`${reuniao.duracaoMinutos} min`}</span>}
          <span>{`pico de ${reuniao.picoParticipantes}`}</span>
        </span>
      </header>
      <ul className="divide-y divide-[#3c4043]">
        {reuniao.participacoes.map((p) => (
          <LinhaDoHistorico key={`${p.identity}-${p.entrou}`} p={p} />
        ))}
      </ul>
    </article>
  );
}

export function PainelPage(): JSX.Element {
  const navigate = useNavigate();
  const [salas, setSalas] = useState<SalaAoVivo[]>([]);
  const [historico, setHistorico] = useState<ReuniaoNoHistorico[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;

    async function atualizar(): Promise<void> {
      try {
        const [ativas, passadas] = await Promise.all([buscarSalasAtivas(), buscarHistorico()]);
        if (!ativo) return;
        setSalas(ativas);
        setHistorico(passadas);
        setErro(null);
      } catch (e) {
        if (ativo) setErro((e as Error).message);
      }
    }

    void atualizar();
    // Polling: monitoramento não é tempo real crítico, e uma linha de código
    // vale mais que um subsistema de streaming para o caso.
    const timer = setInterval(() => void atualizar(), INTERVALO_MS);
    return () => {
      ativo = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#202124]">
      <header className="flex items-center justify-between border-b border-[#3c4043] px-6 py-4">
        <div className="flex items-baseline gap-3">
          <Link to="/" className="text-xl font-medium text-[#e8eaed]">
            Meet
          </Link>
          <span className="text-sm text-[#9aa0a6]">Painel</span>
        </div>
        <Link
          to="/"
          className="rounded-full px-3 py-1.5 text-sm text-[#9aa0a6] transition hover:bg-white/5 hover:text-[#e8eaed]"
        >
          Voltar
        </Link>
      </header>

      <main className="mx-auto max-w-3xl space-y-10 px-6 py-10">
        <p className="text-sm text-[#9aa0a6]">
          Somente leitura. O painel lê metadados do servidor e não entra nas reuniões.
        </p>

        {erro && <p className="text-[#f28b82]">{erro}</p>}

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-[#9aa0a6] uppercase">
            Agora
            {salas.length > 0 && (
              <span className="rounded-full bg-[#3c4043] px-2 text-xs text-[#e8eaed]">
                {salas.length}
              </span>
            )}
          </h2>
          {salas.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#3c4043] p-6 text-[#9aa0a6]">
              Nenhuma reunião em andamento.
            </p>
          ) : (
            salas.map((s) => (
              <CardDaSala key={s.sid} sala={s} onObservar={(slug) => navigate(`/observar/${slug}`)} />
            ))
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-medium tracking-wide text-[#9aa0a6] uppercase">Histórico</h2>
          {historico.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#3c4043] p-6 text-[#9aa0a6]">
              Nenhuma reunião registrada ainda.
            </p>
          ) : (
            historico.map((r) => <CardDoHistorico key={r.id} reuniao={r} />)
          )}
        </section>
      </main>
    </div>
  );
}
