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

function mockFetch(status: number, body: unknown, failures: unknown = []): void {
  // A página pede as duas coisas: quem está em reunião e quem não conseguiu entrar.
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith('/join-failures')
          ? { ok: true, status: 200, json: () => Promise.resolve(failures) }
          : { ok: status < 400, status, json: () => Promise.resolve(body) },
      ),
    ),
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

  it('avisa quem trocou de rede durante a reunião', async () => {
    const rooms = liveRooms() as Array<{ people: Array<Record<string, unknown>> }>;
    const ana = rooms[0]?.people[0];
    if (ana) ana['networkChanges'] = 3;
    mockFetch(200, rooms);
    renderPage();

    const row = within(await screen.findByRole('row', { name: /Ana/ }));
    expect(row.getByText('trocou de rede 3 vezes')).toBeInTheDocument();
  });

  it('diz que quem está em segundo plano saiu da tela, e há quanto tempo', async () => {
    const rooms = liveRooms() as Array<{ people: Array<Record<string, unknown>> }>;
    rooms[0]?.people.push({
      identity: 'u4',
      name: 'Carla',
      isGuest: false,
      status: 'segundo-plano',
      lastReportAt: new Date(Date.now() - 50_000).toISOString(),
      drops: 0,
      devices: noDevices,
      path: null,
      client: null,
      sample: null,
    });
    mockFetch(200, rooms);
    renderPage();

    const carla = within(await screen.findByRole('row', { name: /Carla/ }));
    expect(carla.getByText('Em segundo plano')).toBeInTheDocument();
    expect(carla.getByText(/fora da tela há \d+ s/)).toBeInTheDocument();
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

  it('lista quem não conseguiu entrar nas últimas 24 h, com o motivo em português', async () => {
    mockFetch(200, [], [
      {
        id: 'f1',
        at: new Date().toISOString(),
        roomName: 'abc-defg-hij',
        identity: 'guest:xyz',
        name: 'Carla',
        isGuest: true,
        reason: 'ServerUnreachable',
        message: 'could not establish signal connection',
        elapsedMs: 15_000,
        online: true,
        network: '187.45.1.x',
        client: { browser: 'Chrome 141', os: 'Windows', mobile: false },
      },
    ]);
    renderPage();

    const section = within(await screen.findByRole('region', { name: /Não conseguiram entrar/ }));
    expect(section.getByText('Carla')).toBeInTheDocument();
    expect(section.getByText(/servidor inalcançável/)).toBeInTheDocument();
    expect(section.getByText(/desistiu depois de 15 s/)).toBeInTheDocument();
    expect(section.getByText(/Chrome 141 · Windows · rede 187\.45\.1\.x/)).toBeInTheDocument();
  });

  it('sem ninguém barrado, não mostra a seção', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    await screen.findByRole('row', { name: /Ana/ });
    expect(screen.queryByRole('region', { name: /Não conseguiram entrar/ })).not.toBeInTheDocument();
  });
});
