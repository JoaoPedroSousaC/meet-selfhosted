import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { DashboardPage } from './DashboardPage';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'admin', name: 'Admin', role: 'ADMIN' },
    loading: false,
    logout: vi.fn(),
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => children,
}));

function mockFetch(rooms: unknown, history: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(url.includes('active-rooms') ? rooms : history),
      }),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

const busyRoom = [
  {
    name: 'abc-defg-hij',
    sid: 'RM_1',
    participants: 2,
    observers: 0,
    since: '2026-08-30T12:00:00.000Z',
    people: [
      {
        identity: 'u1',
        name: 'Ana',
        isGuest: false,
        camera: true,
        microphone: true,
        screen: false,
      },
      {
        identity: 'guest:x',
        name: 'Visitante',
        isGuest: true,
        camera: false,
        microphone: false,
        screen: true,
      },
    ],
  },
];

describe('DashboardPage', () => {
  it('mostra a sala ativa com a contagem de pessoas', async () => {
    mockFetch(busyRoom, []);
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('abc-defg-hij')).toBeInTheDocument();
    expect(screen.getByText('2 pessoas')).toBeInTheDocument();
  });

  it('mostra o status de cada pessoa', async () => {
    mockFetch(busyRoom, []);
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(screen.getByLabelText('Ana: câmera ligada')).toBeInTheDocument();
    expect(screen.getByLabelText('Visitante: microfone mudo')).toBeInTheDocument();
    expect(screen.getByLabelText('Visitante: compartilhando tela')).toBeInTheDocument();
  });

  it('marca convidado como nome não verificado', async () => {
    // Sem isto o painel afirmaria que "Visitante" esteve na reunião, quando o
    // que se sabe é que alguém digitou "Visitante".
    mockFetch(busyRoom, []);
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTitle(/nome não verificado/i)).toBeInTheDocument();
  });

  it('avisa quando não há reunião em andamento', async () => {
    mockFetch([], []);
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Nenhuma reunião em andamento/)).toBeInTheDocument();
  });

  it('mostra o histórico com duração e pico', async () => {
    mockFetch(
      [],
      [
        {
          id: 's1',
          room: 'abc-defg-hij',
          roomSid: 'RM_hist',
          startedAt: '2026-08-30T12:00:00.000Z',
          endedAt: '2026-08-30T13:08:00.000Z',
          durationMinutes: 68,
          peakParticipants: 3,
          participations: [
            {
              identity: 'u1',
              name: 'Ana',
              isGuest: false,
              joinedAt: '2026-08-30T12:03:00.000Z',
              leftAt: '2026-08-30T13:11:00.000Z',
              durationMinutes: 68,
              closedBy: 'OBSERVED',
            },
          ],
        },
      ],
    );
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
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
          room: 'abc-defg-hij',
          roomSid: 'RM_hist',
          startedAt: '2026-08-30T12:00:00.000Z',
          endedAt: '2026-08-30T13:00:00.000Z',
          durationMinutes: 60,
          peakParticipants: 1,
          participations: [
            {
              identity: 'u1',
              name: 'Ana',
              isGuest: false,
              joinedAt: '2026-08-30T12:00:00.000Z',
              leftAt: '2026-08-30T13:00:00.000Z',
              durationMinutes: 60,
              closedBy: 'RECONCILED',
            },
          ],
        },
      ],
    );
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTitle(/saída inferida/i)).toBeInTheDocument();
  });

  it('no histórico, o nome leva ao detalhe de conexão da pessoa naquela reunião', async () => {
    mockFetch(
      [],
      [
        {
          id: 's1',
          room: 'abc-defg-hij',
          roomSid: 'RM_hist',
          startedAt: '2026-08-30T12:00:00.000Z',
          endedAt: '2026-08-30T13:00:00.000Z',
          durationMinutes: 60,
          peakParticipants: 1,
          participations: [
            {
              identity: 'guest:x',
              name: 'Visitante',
              isGuest: true,
              joinedAt: '2026-08-30T12:00:00.000Z',
              leftAt: '2026-08-30T13:00:00.000Z',
              durationMinutes: 60,
              closedBy: 'OBSERVED',
            },
          ],
        },
      ],
    );
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('link', { name: /Visitante/ })).toHaveAttribute(
      'href',
      '/connections/RM_hist/guest%3Ax',
    );
  });

  it('no histórico, o nome da sala leva à reunião inteira', async () => {
    mockFetch(
      [],
      [
        {
          id: 's1',
          room: 'abc-defg-hij',
          roomSid: 'RM_hist',
          startedAt: '2026-08-30T12:00:00.000Z',
          endedAt: '2026-08-30T13:00:00.000Z',
          durationMinutes: 60,
          peakParticipants: 1,
          participations: [],
        },
      ],
    );
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('link', { name: 'abc-defg-hij' })).toHaveAttribute(
      'href',
      '/meetings/RM_hist',
    );
  });
});
