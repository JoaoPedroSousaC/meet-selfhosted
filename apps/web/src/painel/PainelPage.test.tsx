import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PainelPage } from './PainelPage';

function mockFetch(salas: unknown, historico: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(url.includes('salas-ativas') ? salas : historico),
      }),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

const salaCheia = [
  {
    nome: 'abc-defg-hij',
    sid: 'RM_1',
    participantes: 2,
    observadores: 0,
    desde: '2026-08-30T12:00:00.000Z',
    pessoas: [
      { identity: 'u1', nome: 'Ana', convidado: false, camera: true, microfone: true, tela: false },
      {
        identity: 'guest:x',
        nome: 'Visitante',
        convidado: true,
        camera: false,
        microfone: false,
        tela: true,
      },
    ],
  },
];

describe('PainelPage', () => {
  it('mostra a sala ativa com a contagem de pessoas', async () => {
    mockFetch(salaCheia, []);
    render(<MemoryRouter><PainelPage /></MemoryRouter>);
    expect(await screen.findByText('abc-defg-hij')).toBeInTheDocument();
    expect(screen.getByText('2 pessoas')).toBeInTheDocument();
  });

  it('mostra o status de cada pessoa', async () => {
    mockFetch(salaCheia, []);
    render(<MemoryRouter><PainelPage /></MemoryRouter>);
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(screen.getByLabelText('Ana: câmera ligada')).toBeInTheDocument();
    expect(screen.getByLabelText('Visitante: microfone mudo')).toBeInTheDocument();
    expect(screen.getByLabelText('Visitante: compartilhando tela')).toBeInTheDocument();
  });

  it('marca convidado como nome não verificado', async () => {
    // Sem isto o painel afirmaria que "Visitante" esteve na reunião, quando o
    // que se sabe é que alguém digitou "Visitante".
    mockFetch(salaCheia, []);
    render(<MemoryRouter><PainelPage /></MemoryRouter>);
    expect(await screen.findByTitle(/nome não verificado/i)).toBeInTheDocument();
  });

  it('avisa quando não há reunião em andamento', async () => {
    mockFetch([], []);
    render(<MemoryRouter><PainelPage /></MemoryRouter>);
    expect(await screen.findByText(/Nenhuma reunião em andamento/)).toBeInTheDocument();
  });

  it('mostra o histórico com duração e pico', async () => {
    mockFetch(
      [],
      [
        {
          id: 's1',
          sala: 'abc-defg-hij',
          inicio: '2026-08-30T12:00:00.000Z',
          fim: '2026-08-30T13:08:00.000Z',
          duracaoMinutos: 68,
          picoParticipantes: 3,
          participacoes: [
            {
              identity: 'u1',
              nome: 'Ana',
              convidado: false,
              entrou: '2026-08-30T12:03:00.000Z',
              saiu: '2026-08-30T13:11:00.000Z',
              duracaoMinutos: 68,
              fechamento: 'OBSERVED',
            },
          ],
        },
      ],
    );
    render(<MemoryRouter><PainelPage /></MemoryRouter>);
    expect(await screen.findByText('pico de 3')).toBeInTheDocument();
    // Duas vezes: o total da reunião e a permanência da Ana.
    expect(screen.getAllByText('68 min')).toHaveLength(2);
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });

  it('marca participação encerrada por reconciliação', async () => {
    // O registro foi inferido, não observado — a auditoria precisa distinguir.
    mockFetch(
      [],
      [
        {
          id: 's1',
          sala: 'abc-defg-hij',
          inicio: '2026-08-30T12:00:00.000Z',
          fim: '2026-08-30T13:00:00.000Z',
          duracaoMinutos: 60,
          picoParticipantes: 1,
          participacoes: [
            {
              identity: 'u1',
              nome: 'Ana',
              convidado: false,
              entrou: '2026-08-30T12:00:00.000Z',
              saiu: '2026-08-30T13:00:00.000Z',
              duracaoMinutos: 60,
              fechamento: 'RECONCILED',
            },
          ],
        },
      ],
    );
    render(<MemoryRouter><PainelPage /></MemoryRouter>);
    expect(await screen.findByTitle(/saída inferida/i)).toBeInTheDocument();
  });
});
