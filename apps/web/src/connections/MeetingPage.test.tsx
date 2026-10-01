import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MeetingPage } from './MeetingPage';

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

const T0 = Date.parse('2026-10-01T14:00:00.000Z');
const at = (minute: number): string => new Date(T0 + minute * 60_000).toISOString();

function meeting(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    roomName: 'abc-defg-hij',
    roomSid: 'RM_1',
    startedAt: at(0),
    endedAt: at(60),
    live: false,
    lanes: [
      {
        identity: 'u-ana',
        name: 'Ana',
        isGuest: false,
        presence: [{ from: at(0), to: at(60) }],
        drops: [{ from: at(35), to: at(35.2) }],
        unstable: [{ from: at(20), to: at(22) }],
      },
      {
        identity: 'guest:abc',
        name: 'Visitante',
        isGuest: true,
        presence: [{ from: at(5), to: at(60) }],
        drops: [
          { from: at(35.5), to: at(36) },
          { from: at(50), to: at(50.5) },
        ],
        unstable: [],
      },
    ],
    incidents: [
      {
        kind: 'coletiva',
        from: at(35),
        to: at(36),
        people: [
          { identity: 'u-ana', name: 'Ana' },
          { identity: 'guest:abc', name: 'Visitante' },
        ],
        present: 2,
      },
      {
        kind: 'individual',
        from: at(50),
        to: at(50.5),
        people: [{ identity: 'guest:abc', name: 'Visitante' }],
        present: 2,
      },
    ],
    ...over,
  };
}

function renderPage(): void {
  render(
    <MemoryRouter initialEntries={['/meetings/RM_1']}>
      <Routes>
        <Route path="/meetings/:roomSid" element={<MeetingPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function hm(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

describe('MeetingPage', () => {
  it('busca a reunião pedida', async () => {
    respond(200, meeting());
    renderPage();
    await screen.findByRole('heading', { name: 'abc-defg-hij' });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/admin/connections/RM_1');
  });

  it('resume participantes, quedas e quedas coletivas', async () => {
    respond(200, meeting());
    renderPage();
    await screen.findByRole('heading', { name: 'abc-defg-hij' });

    expect(screen.getByText('Participantes').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Quedas').nextSibling).toHaveTextContent('3');
    expect(screen.getByText('Quedas coletivas').nextSibling).toHaveTextContent('1');
  });

  it('desenha uma faixa por pessoa, com quedas e instabilidade descritas', async () => {
    respond(200, meeting());
    renderPage();

    const ana = await screen.findByRole('listitem', { name: 'Ana' });
    expect(within(ana).getByRole('link', { name: 'Ana' })).toHaveAttribute(
      'href',
      '/connections/RM_1/u-ana',
    );
    expect(within(ana).getByLabelText(/^queda das .* \(12 s\)$/)).toBeInTheDocument();
    expect(within(ana).getByLabelText(/^instável das .* \(2 min\)$/)).toBeInTheDocument();

    const visitor = screen.getByRole('listitem', { name: 'Visitante' });
    expect(within(visitor).getAllByLabelText(/^queda das/)).toHaveLength(2);
    expect(within(visitor).getByRole('link', { name: /Visitante/ })).toHaveAttribute(
      'href',
      '/connections/RM_1/guest%3Aabc',
    );
  });

  it('explica a queda coletiva e aponta o horário para olhar o Grafana', async () => {
    respond(200, meeting());
    renderPage();

    expect(
      await screen.findByText(
        `queda coletiva: 2 de 2 pessoas (Ana, Visitante). Provável problema no servidor ou na rede dele; confira o Grafana entre ${hm(at(34))} e ${hm(at(37))}.`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Visitante caiu por 30 s: problema na conexão da pessoa.'),
    ).toBeInTheDocument();
  });

  it('diz quando não houve queda', async () => {
    respond(200, meeting({ incidents: [] }));
    renderPage();
    expect(await screen.findByText('Nenhuma queda registrada nesta reunião.')).toBeInTheDocument();
  });

  it('marca a reunião em andamento', async () => {
    respond(200, meeting({ live: true, endedAt: null }));
    renderPage();
    expect(await screen.findByText('em andamento')).toBeInTheDocument();
  });

  it('mostra o erro da API', async () => {
    respond(404, { message: 'Nenhum registro desta reunião' });
    renderPage();
    expect(await screen.findByText('Nenhum registro desta reunião')).toBeInTheDocument();
  });
});
