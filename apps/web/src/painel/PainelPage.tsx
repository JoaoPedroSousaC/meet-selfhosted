import { useEffect, useState, type JSX } from 'react';
import { useNavigate } from 'react-router-dom';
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
      className={ativo ? 'text-emerald-600' : 'text-slate-300'}
    >
      {simbolo}
    </span>
  );
}

function NomeComOrigem({ pessoa }: { pessoa: { nome: string; convidado: boolean } }): JSX.Element {
  return (
    <span className="flex items-center gap-1">
      <span className="text-slate-800">{pessoa.nome}</span>
      {pessoa.convidado && (
        <span
          title="convidado — nome não verificado"
          className="rounded bg-amber-100 px-1 text-[10px] font-medium text-amber-800"
        >
          convidado
        </span>
      )}
    </span>
  );
}

function LinhaAoVivo({ pessoa }: { pessoa: PessoaAoVivo }): JSX.Element {
  return (
    <li className="flex items-center justify-between py-1">
      <NomeComOrigem pessoa={pessoa} />
      <span className="flex gap-2 text-sm">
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
    <li className="flex items-center justify-between py-1 text-sm">
      <NomeComOrigem pessoa={p} />
      <span className="flex items-center gap-2 text-slate-500">
        <span>
          {hora(p.entrou)}–{p.saiu ? hora(p.saiu) : '…'}
        </span>
        {p.duracaoMinutos !== null && <span>{`${p.duracaoMinutos} min`}</span>}
        {p.fechamento === 'RECONCILED' && (
          <span
            title="saída inferida — o evento de saída nunca chegou"
            className="rounded bg-slate-200 px-1 text-[10px] text-slate-600"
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
    <article className="rounded border border-slate-200 p-4">
      <header className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="font-medium text-slate-900">{sala.nome}</h3>
        <div className="flex items-center gap-3">
          <span className="flex gap-2 text-sm text-slate-500">
            <span>{`${sala.participantes} ${sala.participantes === 1 ? 'pessoa' : 'pessoas'}`}</span>
            {sala.observadores > 0 && (
              <span className="text-amber-700" title="admins observando em silêncio">
                {`👁 ${sala.observadores}`}
              </span>
            )}
            <span>desde {hora(sala.desde)}</span>
          </span>
          <button
            type="button"
            onClick={() => onObservar(sala.nome)}
            className="shrink-0 rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white transition hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:outline-none"
          >
            Assistir em silêncio
          </button>
        </div>
      </header>
      <ul className="divide-y divide-slate-100">
        {sala.pessoas.map((p) => (
          <LinhaAoVivo key={p.identity} pessoa={p} />
        ))}
      </ul>
    </article>
  );
}

function CardDoHistorico({ reuniao }: { reuniao: ReuniaoNoHistorico }): JSX.Element {
  return (
    <article className="rounded border border-slate-200 p-4">
      <header className="mb-2 flex items-baseline justify-between">
        <h3 className="font-medium text-slate-900">{reuniao.sala}</h3>
        <span className="flex gap-2 text-sm text-slate-500">
          <span>{dataEHora(reuniao.inicio)}</span>
          {reuniao.duracaoMinutos !== null && <span>{`${reuniao.duracaoMinutos} min`}</span>}
          <span>{`pico de ${reuniao.picoParticipantes}`}</span>
        </span>
      </header>
      <ul className="divide-y divide-slate-100">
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
    <main className="mx-auto max-w-3xl space-y-10 p-8">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Painel</h1>
        <p className="text-sm text-slate-500">
          Somente leitura. O painel lê metadados do servidor e não entra nas reuniões.
        </p>
      </header>

      {erro && <p className="text-red-600">{erro}</p>}

      <section className="space-y-3">
        <h2 className="text-sm font-medium tracking-wide text-slate-500 uppercase">Agora</h2>
        {salas.length === 0 ? (
          <p className="text-slate-500">Nenhuma reunião em andamento.</p>
        ) : (
          salas.map((s) => (
            <CardDaSala key={s.sid} sala={s} onObservar={(slug) => navigate(`/observar/${slug}`)} />
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium tracking-wide text-slate-500 uppercase">Histórico</h2>
        {historico.length === 0 ? (
          <p className="text-slate-500">Nenhuma reunião registrada ainda.</p>
        ) : (
          historico.map((r) => <CardDoHistorico key={r.id} reuniao={r} />)
        )}
      </section>
    </main>
  );
}
