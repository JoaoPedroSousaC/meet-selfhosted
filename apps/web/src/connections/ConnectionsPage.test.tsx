import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptySample } from '@meet/shared';
import { ConnectionsPage } from './ConnectionsPage';

// A página usa a barra lateral, que lê a sessão.
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'admin', name: 'Admin', role: 'ADMIN' },
    loading: false,
    logout: vi.fn(),
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => children,
}));

function mockFetch(status: number, body: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: status < 400, status, json: () => Promise.resolve(body) }),
  );
}

afterEach(() => vi.unstubAllGlobals());

const { id: _id, ...blank } = emptySample('x', new Date().toISOString());
const noDevices = { microphone: null, camera: null, speaker: null };

function liveRooms(): unknown {
  return [
    {
      name: 'abc-defg-hij',
      sid: 'RM_1',
      since: '2026-10-01T14:00:00.000Z',
      people: [
        {
          identity: 'u1',
          name: 'Ana',
          isGuest: false,
          status: 'boa',
          lastReportAt: new Date().toISOString(),
          drops: 1,
          devices: { microphone: 'xpto', camera: 'FaceTime HD', speaker: null },
          path: 'udp',
          client: { browser: 'Chrome 126', os: 'macOS', mobile: false },
          sample: { ...blank, rttMs: 42, upLossPct: 1.3, downLossPct: 0, sendKbps: 220, recvKbps: 2200 },
        },
        {
          identity: 'guest:abc',
          name: 'Visitante',
          isGuest: true,
          status: 'caiu',
          lastReportAt: new Date(Date.now() - 40_000).toISOString(),
          drops: 3,
          devices: noDevices,
          path: null,
          client: null,
          sample: null,
        },
        {
          identity: 'u3',
          name: 'Bruno',
          isGuest: false,
          status: 'sem-telemetria',
          lastReportAt: null,
          drops: 0,
          devices: noDevices,
          path: null,
          client: null,
          sample: null,
        },
      ],
    },
  ];
}

function renderPage(): void {
  render(
    <MemoryRouter>
      <ConnectionsPage />
    </MemoryRouter>,
  );
}

describe('ConnectionsPage', () => {
  it('mostra o status, os números e os aparelhos de cada pessoa', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    const ana = within(await screen.findByRole('row', { name: /Ana/ }));
    expect(ana.getByText('Boa')).toBeInTheDocument();
    expect(ana.getByText('42 ms')).toBeInTheDocument();
    expect(ana.getByText('↑ 1,3% · ↓ 0%')).toBeInTheDocument();
    expect(ana.getByText('↑ 220 kbps · ↓ 2,2 Mbps')).toBeInTheDocument();
    expect(ana.getByText('xpto')).toBeInTheDocument();
    expect(ana.getByText('FaceTime HD')).toBeInTheDocument();
    expect(ana.getByText('Chrome 126 · macOS')).toBeInTheDocument();
  });

  it('diz há quanto tempo quem caiu não reporta', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    const visitor = within(await screen.findByRole('row', { name: /Visitante/ }));
    expect(visitor.getByText('Caiu')).toBeInTheDocument();
    expect(visitor.getByText(/sem reporte há \d+ s/)).toBeInTheDocument();
    expect(visitor.getByText('3')).toBeInTheDocument();
  });

  it('mostra travessão para quem não tem telemetria', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    const bruno = within(await screen.findByRole('row', { name: /Bruno/ }));
    expect(bruno.getByText('Sem telemetria')).toBeInTheDocument();
    expect(bruno.getAllByText('—').length).toBeGreaterThanOrEqual(4);
  });

  it('leva ao detalhe da pessoa, com a identity de convidado codificada', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    expect(await screen.findByRole('link', { name: /Visitante/ })).toHaveAttribute(
      'href',
      '/connections/RM_1/guest%3Aabc',
    );
  });

  it('avisa quando não há reunião em andamento', async () => {
    mockFetch(200, []);
    renderPage();
    expect(await screen.findByText('Nenhuma reunião em andamento.')).toBeInTheDocument();
  });

  it('mostra o erro da API', async () => {
    mockFetch(403, { message: 'Permissão insuficiente' });
    renderPage();
    expect(await screen.findByText('Permissão insuficiente')).toBeInTheDocument();
  });

  it('a barra lateral tem o item Conexões para o admin', async () => {
    mockFetch(200, []);
    renderPage();
    expect(await screen.findByRole('link', { name: 'Conexões' })).toHaveAttribute(
      'href',
      '/connections',
    );
  });

  it('o nome da sala leva à reunião inteira', async () => {
    mockFetch(200, liveRooms());
    renderPage();
    expect(await screen.findByRole('link', { name: 'abc-defg-hij' })).toHaveAttribute(
      'href',
      '/meetings/RM_1',
    );
  });
});
