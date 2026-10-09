import { act, fireEvent, render, screen, within } from '@testing-library/react';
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

type Response = { status: number; body: unknown };

/**
 * A página pede as duas coisas: quem está em reunião e quem não conseguiu
 * entrar. `live` pode ser uma fila: cada atualização consome a próxima
 * resposta, e a última se repete.
 */
function mockFetch(
  status: number,
  body: unknown,
  failures: unknown = [],
  next: Response[] = [],
): void {
  const queue: Response[] = [{ status, body }, ...next];
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/join-failures')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(failures) });
      }
      const response = queue.length > 1 ? queue.shift() : queue[0];
      return Promise.resolve({
        ok: (response?.status ?? 500) < 400,
        status: response?.status,
        json: () => Promise.resolve(response?.body),
      });
    }),
  );
}

/** Quantas vezes a lista ao vivo foi pedida. */
function livePolls(): number {
  return vi
    .mocked(fetch)
    .mock.calls.filter(([url]) => String(url).endsWith('/api/admin/connections')).length;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const { id: _id, ...blank } = emptySample('x', new Date().toISOString());
const noDevices = { microphone: null, camera: null, speaker: null };

type Person = Record<string, unknown>;

function person(fields: Person): Person {
  return {
    isGuest: false,
    status: 'boa',
    lastReportAt: new Date().toISOString(),
    drops: 0,
    devices: noDevices,
    path: null,
    client: null,
    networkChanges: 0,
    network: null,
    sample: null,
    recentRtt: [],
    ...fields,
  };
}

function liveRooms(): Array<{ name: string; sid: string; since: string; people: Person[] }> {
  return [
    {
      name: 'abc-defg-hij',
      sid: 'RM_1',
      since: '2026-10-01T14:00:00.000Z',
      people: [
        person({
          identity: 'u1',
          name: 'Ana',
          drops: 1,
          devices: { microphone: 'xpto', camera: 'FaceTime HD', speaker: null },
          path: 'udp',
          client: { browser: 'Chrome 126', os: 'macOS', mobile: false },
          network: { type: 'wifi', speed: '4g' },
          sample: {
            ...blank,
            rttMs: 42,
            jitterMs: 6,
            upLossPct: 1.3,
            downLossPct: 0,
            sendKbps: 220,
            recvKbps: 2200,
          },
          recentRtt: [40, 44, null, 41, 42],
        }),
        person({
          identity: 'guest:abc',
          name: 'Visitante',
          isGuest: true,
          status: 'caiu',
          lastReportAt: new Date(Date.now() - 40_000).toISOString(),
          drops: 3,
        }),
        person({
          identity: 'u3',
          name: 'Bruno',
          status: 'sem-telemetria',
          lastReportAt: null,
        }),
      ],
    },
  ];
}

/** O texto de cada célula da linha, na ordem das colunas (a da pessoa é o cabeçalho da linha). */
function cellTexts(row: HTMLElement): string[] {
  return within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent ?? '');
}

/** A célula da linha que mostra este valor. */
function cellWith(row: HTMLElement, text: string): HTMLElement {
  const cell = within(row).getByText(text).closest('td');
  if (!cell) throw new Error(`nenhuma célula com ${text}`);
  return cell;
}

function renderPage(): void {
  render(
    <MemoryRouter>
      <ConnectionsPage />
    </MemoryRouter>,
  );
}

describe('ConnectionsPage', () => {
  it('mostra cada número na sua coluna, com a unidade só no cabeçalho', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    const row = await screen.findByRole('row', { name: /Ana/ });
    // Status | Latência, Jitter | Perda: Envio, Receb. | Banda: Envio, Receb. | Caminho, Tipo | Quedas
    expect(cellTexts(row)).toEqual([
      'Boa',
      '42',
      '6',
      '1,3',
      '0',
      '220',
      '2.200',
      'UDP direto',
      'Wi-Fi (4g)',
      '1',
    ]);
    const ana = within(row);
    expect(ana.getByText('Chrome 126 · macOS')).toBeInTheDocument();
    // Os aparelhos saem da tabela e ficam no tooltip da pessoa.
    expect(ana.getByRole('rowheader')).toHaveAttribute(
      'title',
      'microfone: xpto · câmera: FaceTime HD',
    );
  });

  it('agrupa as colunas em dois níveis, com a unidade de cada uma', async () => {
    mockFetch(200, liveRooms());
    renderPage();
    await screen.findByRole('row', { name: /Ana/ });

    for (const group of ['Conexão', 'Perda de pacotes', 'Banda', 'Rede']) {
      expect(screen.getByRole('columnheader', { name: group })).toHaveAttribute('colspan', '2');
    }
    expect(screen.getByRole('columnheader', { name: /Latência/ })).toHaveTextContent('ms');
    expect(
      screen.getAllByRole('columnheader', { name: /^Envio/ }).map((h) => h.textContent),
    ).toEqual(['Envio%', 'Enviokbps']);
    expect(screen.getAllByRole('columnheader', { name: /^Receb\./ })).toHaveLength(2);
    expect(screen.getByRole('columnheader', { name: 'Caminho' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Tipo' })).toBeInTheDocument();
  });

  it('desenha o traço de latência dos últimos 2 minutos antes do número', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    const ana = within(await screen.findByRole('row', { name: /Ana/ }));
    const spark = ana.getByRole('img', { name: /latência nos últimos 2 min/ });
    // A leitura sem RTT corta o traço em dois.
    expect(spark.querySelectorAll('polyline')).toHaveLength(2);
    // Quem nunca reportou não tem traço.
    const bruno = within(screen.getByRole('row', { name: /Bruno/ }));
    expect(bruno.queryByRole('img', { name: /latência/ })).not.toBeInTheDocument();
  });

  it('marca o que passou do limite: atenção com bolinha, ruim com marca vermelha', async () => {
    const rooms = liveRooms();
    rooms[0]?.people.push(
      person({
        identity: 'u5',
        name: 'Dani',
        status: 'instavel',
        sample: { ...blank, rttMs: 312, jitterMs: 41, upLossPct: 6.2, downLossPct: 1.1 },
      }),
    );
    mockFetch(200, rooms);
    renderPage();

    const row = await screen.findByRole('row', { name: /Dani/ });
    expect(within(cellWith(row, '312')).getByRole('img', { name: 'ruim' })).toBeInTheDocument();
    expect(within(cellWith(row, '41')).getByRole('img', { name: 'atenção' })).toBeInTheDocument();
    expect(within(cellWith(row, '6,2')).getByRole('img', { name: 'ruim' })).toBeInTheDocument();
    // 1,1% está abaixo do limite de atenção.
    expect(within(cellWith(row, '1,1')).queryByRole('img')).not.toBeInTheDocument();
    // E quem está dentro dos limites não ganha marca nenhuma.
    const ana = await screen.findByRole('row', { name: /Ana/ });
    expect(within(cellWith(ana, '42')).queryByRole('img', { name: /atenção|ruim/ })).toBeNull();
  });

  it('marca quedas acima de zero como ruins', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    const visitor = await screen.findByRole('row', { name: /Visitante/ });
    expect(within(cellWith(visitor, '3')).getByRole('img', { name: 'ruim' })).toBeInTheDocument();
    const bruno = screen.getByRole('row', { name: /Bruno/ });
    expect(within(cellWith(bruno, '0')).queryByRole('img')).not.toBeInTheDocument();
  });

  it('marca o caminho por TCP e por relay, que indicam rede restrita', async () => {
    const rooms = liveRooms();
    rooms[0]?.people.push(
      person({ identity: 'u6', name: 'Edu', path: 'tcp' }),
      person({ identity: 'u7', name: 'Fábio', path: 'relay' }),
    );
    mockFetch(200, rooms);
    renderPage();

    const edu = await screen.findByRole('row', { name: /Edu/ });
    expect(within(cellWith(edu, 'TCP')).getByRole('img', { name: 'atenção' })).toBeInTheDocument();
    const fabio = screen.getByRole('row', { name: /Fábio/ });
    expect(
      within(cellWith(fabio, 'Relay (TURN)')).getByRole('img', { name: 'atenção' }),
    ).toBeInTheDocument();
    const ana = screen.getByRole('row', { name: /Ana/ });
    expect(within(cellWith(ana, 'UDP direto')).queryByRole('img')).not.toBeInTheDocument();
  });

  it('diz o tipo de rede com o nome em português, ou só a velocidade', async () => {
    const rooms = liveRooms();
    rooms[0]?.people.push(
      person({ identity: 'u8', name: 'Gil', network: { type: 'cellular', speed: '3g' } }),
      person({ identity: 'u9', name: 'Hugo', network: { type: null, speed: '4g' } }),
    );
    mockFetch(200, rooms);
    renderPage();

    expect(
      within(await screen.findByRole('row', { name: /Gil/ })).getByText('celular (3g)'),
    ).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Hugo/ })).getByText('4g')).toBeInTheDocument();
  });

  it('ordena por gravidade e, dentro de cada grupo, por nome', async () => {
    const rooms = liveRooms();
    rooms[0]?.people.push(
      person({ identity: 'u10', name: 'Carla', status: 'segundo-plano' }),
      person({ identity: 'u11', name: 'Dani', status: 'instavel' }),
      person({ identity: 'u12', name: 'Abel', status: 'boa' }),
      person({ identity: 'u13', name: 'Zélia', status: 'caiu' }),
    );
    mockFetch(200, rooms);
    renderPage();

    await screen.findByRole('row', { name: /Ana/ });
    const names = screen
      .getAllByRole('rowheader')
      .map((header) => within(header).getByRole('link').textContent);
    expect(names).toEqual(['Visitanteconvidado', 'Zélia', 'Carla', 'Dani', 'Bruno', 'Abel', 'Ana']);
  });

  it('resume todas as reuniões numa linha, só com os status que existem', async () => {
    const rooms = liveRooms();
    rooms.push({
      name: 'kmn-pqrs-tuv',
      sid: 'RM_2',
      since: '2026-10-01T14:05:00.000Z',
      people: [
        person({ identity: 'u20', name: 'Eduardo' }),
        person({ identity: 'u21', name: 'Fernanda', status: 'caiu' }),
      ],
    });
    mockFetch(200, rooms);
    renderPage();

    const summary = await screen.findByRole('region', { name: 'Resumo' });
    expect(summary).toHaveTextContent('2 reuniões agora · 5 pessoas · 2 caíram');
    expect(summary).not.toHaveTextContent(/instáve|segundo plano/);
  });

  it('cada sala diz quantas pessoas, desde quando e a mistura de status', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    const card = (await screen.findByRole('link', { name: 'abc-defg-hij' })).closest('article');
    if (!card) throw new Error('sem cartão');
    const since = new Date('2026-10-01T14:00:00.000Z').toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    expect(within(card).getByText(`3 pessoas · desde ${since}`)).toBeInTheDocument();
    expect(within(card).getByText('1 caiu')).toBeInTheDocument();
    expect(within(card).getByText('1 sem telemetria')).toBeInTheDocument();
    expect(within(card).getByText('1 boa')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Ver a reunião inteira' })).toHaveAttribute(
      'href',
      '/meetings/RM_1',
    );
  });

  it('o filtro "Só com problema" esconde quem está boa', async () => {
    const rooms = liveRooms();
    rooms.push({
      name: 'kmn-pqrs-tuv',
      sid: 'RM_2',
      since: '2026-10-01T14:05:00.000Z',
      people: [person({ identity: 'u20', name: 'Eduardo' })],
    });
    mockFetch(200, rooms);
    renderPage();

    await screen.findByRole('row', { name: /Ana/ });
    const filter = screen.getByRole('button', { name: 'Só com problema' });
    expect(filter).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(filter);

    expect(filter).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('row', { name: /Ana/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Eduardo/ })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Visitante/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Bruno/ })).toBeInTheDocument();
    expect(screen.getByText('Ninguém com problema nesta reunião.')).toBeInTheDocument();

    fireEvent.click(filter);
    expect(screen.getByRole('row', { name: /Ana/ })).toBeInTheDocument();
  });

  it('pausa e retoma a atualização a cada 5 s', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    mockFetch(200, liveRooms());
    renderPage();
    await screen.findByRole('row', { name: /Ana/ });
    expect(livePolls()).toBe(1);

    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(livePolls()).toBe(2);

    // O rótulo é que diz o estado: aria-pressed junto com rótulo que muda
    // faria o leitor de tela anunciar "Retomar, pressionado".
    const pause = screen.getByRole('button', { name: 'Pausar' });
    expect(pause).not.toHaveAttribute('aria-pressed');
    fireEvent.click(pause);
    const resume = screen.getByRole('button', { name: 'Retomar' });
    expect(screen.getByText(/^Pausado às \d{2}:\d{2}:\d{2}$/)).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(livePolls()).toBe(2);

    // Retomar atualiza na hora, sem esperar o próximo intervalo.
    fireEvent.click(resume);
    expect(livePolls()).toBe(3);
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(livePolls()).toBe(4);
  });

  it('conta o tempo desde a última atualização que deu certo', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    mockFetch(200, liveRooms(), [], [{ status: 500, body: { message: 'API fora do ar' } }]);
    renderPage();
    expect(await screen.findByText('Atualizado há 0 s')).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByText('Atualizado há 3 s')).toBeInTheDocument();

    // A atualização seguinte falha: a lista fica, e o tempo continua contando.
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(await screen.findByText('API fora do ar')).toBeInTheDocument();
    expect(screen.getByText('Atualizado há 7 s')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Ana/ })).toBeInTheDocument();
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
    const rooms = liveRooms();
    const ana = rooms[0]?.people[0];
    if (ana) ana['networkChanges'] = 3;
    mockFetch(200, rooms);
    renderPage();

    const row = within(await screen.findByRole('row', { name: /Ana/ }));
    expect(row.getByText('trocou de rede 3 vezes')).toBeInTheDocument();
  });

  it('diz que quem está em segundo plano saiu da tela, e há quanto tempo', async () => {
    const rooms = liveRooms();
    rooms[0]?.people.push(
      person({
        identity: 'u4',
        name: 'Carla',
        status: 'segundo-plano',
        lastReportAt: new Date(Date.now() - 50_000).toISOString(),
      }),
    );
    mockFetch(200, rooms);
    renderPage();

    const carla = within(await screen.findByRole('row', { name: /Carla/ }));
    expect(carla.getByText('Em segundo plano')).toBeInTheDocument();
    expect(carla.getByText(/fora da tela há \d+ s/)).toBeInTheDocument();
  });

  it('mostra travessão para quem não tem telemetria', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    const bruno = await screen.findByRole('row', { name: /Bruno/ });
    expect(within(bruno).getByText('Sem telemetria')).toBeInTheDocument();
    // Tudo menos o status e as quedas.
    expect(cellTexts(bruno).filter((text) => text === '—')).toHaveLength(8);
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

  it('mostra o nome dado à sala, com o código ao lado', async () => {
    const rooms = liveRooms() as Array<Record<string, unknown>>;
    if (rooms[0]) rooms[0]['title'] = 'Planejamento semanal';
    mockFetch(200, rooms);
    renderPage();

    const link = await screen.findByRole('link', { name: 'Planejamento semanal' });
    expect(link).toHaveAttribute('href', '/meetings/RM_1');
    expect(within(link.closest('article') as HTMLElement).getByText(/^abc-defg-hij ·$/)).toBeInTheDocument();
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
    mockFetch(200, liveRooms(), [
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

    const region = await screen.findByRole('region', { name: /Não conseguiram entrar/ });
    const section = within(region);
    expect(section.getByText('Carla')).toBeInTheDocument();
    expect(section.getByText(/servidor inalcançável/)).toBeInTheDocument();
    expect(section.getByText(/desistiu depois de 15 s/)).toBeInTheDocument();
    expect(section.getByText(/Chrome 141 · Windows · rede 187\.45\.1\.x/)).toBeInTheDocument();
    // Depois dos cartões das reuniões.
    const card = screen.getByRole('link', { name: 'abc-defg-hij' }).closest('article');
    expect(card?.compareDocumentPosition(region)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('sem ninguém barrado, não mostra a seção', async () => {
    mockFetch(200, liveRooms());
    renderPage();

    await screen.findByRole('row', { name: /Ana/ });
    expect(
      screen.queryByRole('region', { name: /Não conseguiram entrar/ }),
    ).not.toBeInTheDocument();
  });
});
