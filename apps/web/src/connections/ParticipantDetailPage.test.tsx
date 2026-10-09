import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptySample } from '@meet/shared';
import { ParticipantDetailPage } from './ParticipantDetailPage';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'admin', name: 'Admin', role: 'ADMIN' },
    loading: false,
    logout: vi.fn(),
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => children,
}));

const fetchMock = vi.fn();

function respond(status: number, body: unknown): void {
  fetchMock
    .mockReset()
    .mockResolvedValue({ ok: status < 400, status, json: () => Promise.resolve(body) });
  vi.stubGlobal('fetch', fetchMock);
}

afterEach(() => vi.unstubAllGlobals());

const { id: _id, ...blank } = emptySample('x', '2026-10-01T15:00:00.000Z');

function detail(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    roomName: 'abc-defg-hij',
    roomSid: 'RM_1',
    identity: 'guest:abc',
    name: 'Visitante',
    isGuest: true,
    joinedAt: '2026-10-01T14:00:00.000Z',
    leftAt: '2026-10-01T15:00:00.000Z',
    live: false,
    drops: 2,
    devices: { microphone: 'xpto', camera: null, speaker: 'Alto-falantes' },
    path: 'relay',
    client: { browser: 'Chrome 126', os: 'macOS', mobile: false },
    publicNetwork: null,
    networkChanges: 0,
    events: [
      {
        id: 'e1',
        type: 'device_changed',
        at: '2026-10-01T14:32:00.000Z',
        data: { kind: 'microphone', from: 'c3po', to: 'xpto' },
      },
      { id: 'e2', type: 'reconnecting', at: '2026-10-01T14:35:00.000Z', data: {} },
      { id: 'e3', type: 'reconnected', at: '2026-10-01T14:35:08.000Z', data: { durationMs: 8000 } },
    ],
    samples: [
      { ...blank, at: '2026-10-01T14:00:10.000Z', rttMs: 40, freezeCount: 1, freezeMs: 500 },
      { ...blank, at: '2026-10-01T14:00:20.000Z', rttMs: 310, freezeCount: 2, freezeMs: 1500 },
    ],
    samplesExpired: false,
    ...over,
  };
}

async function timelineSection(): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { name: 'Linha do tempo' });
  const section = heading.closest('section');
  if (!section) throw new Error('a linha do tempo não está numa <section>');
  return section;
}

function renderPage(): void {
  render(
    // A URL chega codificada, como o link da tela ao vivo monta.
    <MemoryRouter initialEntries={['/connections/RM_1/guest%3Aabc']}>
      <Routes>
        <Route path="/connections/:roomSid/:identity" element={<ParticipantDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ParticipantDetailPage', () => {
  it('busca o detalhe da pessoa certa, com a identity inteira', async () => {
    respond(200, detail());
    renderPage();
    await screen.findByRole('heading', { name: /Visitante/ });

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/admin/connections/RM_1/guest%3Aabc');
  });

  it('mostra quem é, o ambiente, o caminho da mídia e os aparelhos', async () => {
    respond(200, detail());
    renderPage();

    expect(await screen.findByRole('heading', { name: /Visitante/ })).toBeInTheDocument();
    expect(screen.getByText('abc-defg-hij')).toBeInTheDocument();
    expect(screen.getByText('Chrome 126 · macOS')).toBeInTheDocument();
    expect(screen.getByText('Relay (TURN)')).toBeInTheDocument();
    expect(screen.getByText('xpto')).toBeInTheDocument();
    expect(screen.getByText('Alto-falantes')).toBeInTheDocument();
  });

  it('mostra a rede pública e quantas vezes a pessoa trocou de rede', async () => {
    respond(200, detail({ publicNetwork: '189.12.3.x', networkChanges: 2 }));
    renderPage();

    expect(await screen.findByText('189.12.3.x · trocou 2 vezes')).toBeInTheDocument();
  });

  it('com a rede pública de sempre, não fala em troca', async () => {
    respond(200, detail({ publicNetwork: '187.45.1.x', networkChanges: 0 }));
    renderPage();

    expect(await screen.findByText('187.45.1.x')).toBeInTheDocument();
  });

  it('conta a linha do tempo em frases', async () => {
    respond(200, detail());
    renderPage();
    const timeline = within(await timelineSection());

    expect(timeline.getByText('microfone: c3po → xpto')).toBeInTheDocument();
    expect(timeline.getByText('conexão caiu — reconectando…')).toBeInTheDocument();
    expect(timeline.getByText('reconectou em 8 s')).toBeInTheDocument();
  });

  it('resume quedas, pior latência e travamentos', async () => {
    respond(200, detail());
    renderPage();
    await screen.findByRole('heading', { name: /Visitante/ });

    expect(screen.getByText('Quedas').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Pior latência').nextSibling).toHaveTextContent('310 ms');
    expect(screen.getByText('Travamentos de vídeo').nextSibling).toHaveTextContent('3 (2 s)');
  });

  it('mostra as leituras em tabela, com os eventos no meio, e os gráficos a um clique', async () => {
    respond(200, detail());
    renderPage();

    const table = await screen.findByRole('table', { name: 'Leituras' });
    // Dois níveis de cabeçalho + duas leituras + os três eventos intercalados.
    expect(within(table).getAllByRole('row')).toHaveLength(7);
    expect(within(table).getByText('microfone: c3po → xpto')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Gráficos' }));
    expect(screen.getByRole('img', { name: 'Latência (ms)' })).toBeInTheDocument();
    // Perda e banda não foram medidas nestas leituras: o gráfico diz isso.
    expect(screen.getByText('Perda de pacotes (%)')).toBeInTheDocument();
    expect(screen.getByText('Banda (kbps)')).toBeInTheDocument();
  });

  it('explica quando as leituras já foram apagadas pela retenção', async () => {
    respond(200, detail({ samples: [], samplesExpired: true }));
    renderPage();

    expect(await screen.findByText(/já passaram do prazo de retenção/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    // Os eventos são permanentes e continuam na tela.
    expect(screen.getByText('microfone: c3po → xpto')).toBeInTheDocument();
  });

  it('diz quando a pessoa não enviou telemetria nenhuma nesta reunião', async () => {
    respond(200, detail({ samples: [], events: [], samplesExpired: false }));
    renderPage();
    expect(
      await screen.findByText('Esta pessoa não enviou telemetria nesta reunião.'),
    ).toBeInTheDocument();
  });

  it('diz quando ainda não há leituras', async () => {
    respond(200, detail({ samples: [], samplesExpired: false, live: true, leftAt: null }));
    renderPage();
    expect(await screen.findByText(/Ainda não há leituras/)).toBeInTheDocument();
  });

  it('mostra o erro quando não há registro', async () => {
    respond(404, { message: 'Nenhum registro desta pessoa nesta reunião' });
    renderPage();
    expect(
      await screen.findByText('Nenhum registro desta pessoa nesta reunião'),
    ).toBeInTheDocument();
  });

  it('leva à reunião inteira', async () => {
    respond(200, detail());
    renderPage();
    expect(await screen.findByRole('link', { name: 'Ver a reunião inteira' })).toHaveAttribute(
      'href',
      '/meetings/RM_1',
    );
  });
});
