import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const FAIL = Symbol('falha');

type Routes = {
  rooms?: unknown;
  history?: unknown;
  /** A página seguinte, pedida com before. */
  older?: unknown;
  connections?: unknown;
};

function respond(body: unknown): Promise<unknown> {
  return Promise.resolve(
    body === FAIL
      ? { ok: false, status: 500, json: () => Promise.resolve({ message: 'Falhou' }) }
      : { ok: true, status: 200, json: () => Promise.resolve(body) },
  );
}

function mockFetch({ rooms = [], history = [], older = [], connections = [] }: Routes) {
  const fetch = vi.fn().mockImplementation((url: string) => {
    if (url.includes('/admin/active-rooms')) return respond(rooms);
    if (url.includes('/admin/connections')) return respond(connections);
    if (url.includes('/admin/history?before=')) return respond(older);
    if (url.includes('/admin/history')) return respond(history);
    throw new Error(`rota inesperada: ${url}`);
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function renderPage(): void {
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );
}

// Datas no fuso local: "Hoje" e "09:00" são do relógio de quem olha.
const local = (dayOffset: number, hour: number, minute = 0): string =>
  new Date(2026, 9, 9 + dayOffset, hour, minute).toISOString();

beforeEach(() => {
  // Só o Date: os timers de verdade continuam, e os findBy* esperam normalmente.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 9, 15, 0));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function person(identity: string, name: string, isGuest = false) {
  return { identity, name, isGuest, camera: false, microphone: false, screen: false };
}

const busyRoom = [
  {
    name: 'abc-defg-hij',
    title: null,
    sid: 'RM_1',
    participants: 2,
    observers: 0,
    since: '2026-08-30T12:00:00.000Z',
    people: [person('u1', 'Ana'), person('guest:x', 'Visitante', true)],
  },
];

const planning = [
  {
    name: 'qwe-rtyu-iop',
    title: 'Planejamento semanal',
    sid: 'RM_plan',
    participants: 4,
    observers: 1,
    since: local(0, 14, 29),
    people: [
      person('u1', 'Ana Ribeiro'),
      person('u2', 'Bruno Lima'),
      person('u3', 'Carla Souza'),
      person('u4', 'Diego Alves'),
    ],
  },
];

function connection(identity: string, status: string) {
  return { identity, name: identity, isGuest: false, status, drops: 0 };
}

const planningConnections = [
  {
    name: 'qwe-rtyu-iop',
    sid: 'RM_plan',
    since: local(0, 14, 29),
    people: [
      connection('u1', 'boa'),
      connection('u2', 'caiu'),
      connection('u3', 'instavel'),
      connection('u4', 'boa'),
    ],
  },
];

type ParticipationFixture = {
  identity: string;
  name: string;
  isGuest?: boolean;
  joinedAt?: string;
  leftAt?: string | null;
  durationMinutes?: number | null;
  closedBy?: string | null;
  drops?: number;
  mobile?: boolean | null;
};

function participation(p: ParticipationFixture) {
  return {
    isGuest: false,
    joinedAt: '2026-08-30T12:00:00.000Z',
    leftAt: '2026-08-30T13:00:00.000Z',
    durationMinutes: 60,
    closedBy: 'OBSERVED',
    drops: 0,
    mobile: null,
    ...p,
  };
}

type MeetingFixture = {
  id: string;
  room?: string;
  title?: string | null;
  roomSid?: string;
  startedAt?: string;
  endedAt?: string | null;
  durationMinutes?: number | null;
  peakParticipants?: number;
  drops?: number;
  collectiveDrops?: number;
  participations?: ReturnType<typeof participation>[];
};

function meeting(m: MeetingFixture) {
  return {
    room: 'abc-defg-hij',
    title: null,
    roomSid: 'RM_hist',
    startedAt: '2026-08-30T12:00:00.000Z',
    endedAt: '2026-08-30T13:00:00.000Z',
    durationMinutes: 60,
    peakParticipants: 1,
    drops: 0,
    collectiveDrops: 0,
    participations: [],
    ...m,
  };
}

const daily = meeting({
  id: 'm1',
  room: 'qwe-rtyu-iop',
  title: 'Daily do time',
  roomSid: 'RM_daily',
  startedAt: local(0, 9, 0),
  endedAt: local(0, 9, 47),
  durationMinutes: 47,
  peakParticipants: 6,
  drops: 3,
  collectiveDrops: 1,
  participations: [
    participation({
      identity: 'u1',
      name: 'Ana Ribeiro',
      joinedAt: local(0, 9, 0),
      leftAt: local(0, 9, 47),
      drops: 1,
      mobile: false,
    }),
    participation({
      identity: 'u2',
      name: 'Bruno Lima',
      joinedAt: local(0, 9, 1),
      leftAt: local(0, 9, 47),
      drops: 2,
      mobile: true,
    }),
    participation({
      identity: 'guest:c',
      name: 'Carla Souza',
      isGuest: true,
      joinedAt: local(0, 9, 3),
      leftAt: local(0, 9, 40),
      mobile: false,
    }),
    participation({
      identity: 'u4',
      name: 'Diego Alves',
      joinedAt: local(0, 9, 0),
      leftAt: local(0, 9, 47),
      mobile: false,
    }),
    participation({
      identity: 'u5',
      name: 'Eduardo Prado',
      joinedAt: local(0, 9, 5),
      leftAt: local(0, 9, 46),
      closedBy: 'RECONCILED',
    }),
    participation({
      identity: 'u6',
      name: 'Gustavo Reis',
      joinedAt: local(0, 9, 10),
      leftAt: local(0, 9, 30),
      mobile: true,
    }),
  ],
});

const interview = meeting({
  id: 'm2',
  room: 'zxc-vbnm-asd',
  title: 'Entrevista — produto',
  roomSid: 'RM_interview',
  startedAt: local(0, 11, 30),
  endedAt: local(0, 12, 5),
  durationMinutes: 35,
  peakParticipants: 2,
  participations: [participation({ identity: 'u7', name: 'Fernanda Melo' })],
});

const review = meeting({
  id: 'm3',
  room: 'lkj-hgfd-sap',
  title: 'Revisão de sprint',
  roomSid: 'RM_review',
  startedAt: local(-1, 16, 0),
  endedAt: local(-1, 17, 12),
  durationMinutes: 72,
  peakParticipants: 8,
  drops: 1,
  participations: [participation({ identity: 'u2', name: 'Bruno Lima', drops: 1 })],
});

const oldTriage = meeting({
  id: 'm4',
  room: 'kmn-pqrs-tuv',
  title: 'Suporte — triagem',
  roomSid: 'RM_triage',
  startedAt: local(-3, 10, 0),
  endedAt: local(-3, 10, 28),
  durationMinutes: 28,
});

// O histórico vem do mais novo para o mais antigo.
const week = [interview, daily, review];

describe('DashboardPage — cabeçalho', () => {
  it('se chama Painel e avisa que é somente leitura', async () => {
    mockFetch({});
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
    expect(screen.getByText(/Somente leitura/)).toBeInTheDocument();
  });
});

describe('DashboardPage — agora', () => {
  it('mostra a sala ativa com a contagem de pessoas', async () => {
    mockFetch({ rooms: busyRoom });
    renderPage();
    expect(await screen.findByText('abc-defg-hij')).toBeInTheDocument();
    expect(screen.getByText(/^2 pessoas · desde \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(screen.getByText('1 reunião em andamento')).toBeInTheDocument();
  });

  it('usa o nome dado à sala e conta quem observa', async () => {
    mockFetch({ rooms: planning });
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'Planejamento semanal' }),
    ).toBeInTheDocument();
    expect(screen.getByText('4 pessoas · desde 14:29 · 1 admin observando')).toBeInTheDocument();
    expect(screen.getByText('Ana, Bruno, Carla e Diego')).toBeInTheDocument();
  });

  it('mostra a mistura de status das pessoas numa barra com nome acessível', async () => {
    mockFetch({ rooms: planning, connections: planningConnections });
    renderPage();
    expect(
      await screen.findByRole('img', { name: 'Saúde das conexões: 1 caiu, 1 instável, 2 boas' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 caiu')).toBeInTheDocument();
    expect(screen.getByText('1 instável')).toBeInTheDocument();
    expect(screen.getByText('2 boas')).toBeInTheDocument();
  });

  it('casa a sala com a conexão pelo sid, não pelo nome', async () => {
    mockFetch({ rooms: planning, connections: [{ ...planningConnections[0], sid: 'RM_outra' }] });
    renderPage();
    await screen.findByText('Planejamento semanal');
    expect(screen.queryByRole('img', { name: /Saúde das conexões/ })).not.toBeInTheDocument();
  });

  it('sem as conexões, o cartão aparece sem a barra e sem erro', async () => {
    // A barra é um acréscimo: se a telemetria falhar, o resto do painel continua.
    mockFetch({ rooms: planning, connections: FAIL });
    renderPage();
    expect(await screen.findByText('Planejamento semanal')).toBeInTheDocument();
    expect(screen.getByText('Ana, Bruno, Carla e Diego')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Saúde das conexões/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Falhou')).not.toBeInTheDocument();
  });

  it('leva às conexões e à observação silenciosa', async () => {
    mockFetch({ rooms: planning });
    renderPage();
    expect(
      await screen.findByRole('link', { name: /^Conexões de Planejamento semanal/ }),
    ).toHaveAttribute('href', '/connections');
    expect(screen.getByRole('link', { name: 'Assistir silenciosamente' })).toHaveAttribute(
      'href',
      '/watch/qwe-rtyu-iop',
    );
  });

  it('avisa quando não há reunião em andamento', async () => {
    mockFetch({});
    renderPage();
    expect(await screen.findByText(/Nenhuma reunião em andamento/)).toBeInTheDocument();
  });
});

describe('DashboardPage — histórico', () => {
  it('agrupa as reuniões por dia, com hoje e ontem', async () => {
    mockFetch({ history: week });
    renderPage();
    const today = await screen.findByRole('heading', { name: /Hoje · sexta, 9 de outubro/ });
    expect(today).toHaveTextContent('2 reuniões');
    expect(screen.getByRole('heading', { name: /Ontem · quinta, 8 de outubro/ })).toHaveTextContent(
      '1 reunião',
    );
  });

  it('nos outros dias, diz o dia da semana e a data', async () => {
    mockFetch({ history: [oldTriage] });
    renderPage();
    expect(
      await screen.findByRole('heading', { name: /^terça, 6 de outubro/ }),
    ).toBeInTheDocument();
  });

  it('resume cada reunião numa linha', async () => {
    mockFetch({ history: week });
    renderPage();
    const row = (await screen.findByRole('link', { name: /Daily do time/ })).closest('article');
    expect(row).not.toBeNull();
    const inRow = within(row as HTMLElement);
    expect(inRow.getByText('09:00–09:47')).toBeInTheDocument();
    expect(inRow.getByText('47 min · pico de 6')).toBeInTheDocument();
    expect(inRow.getByText('qwe-rtyu-iop')).toBeInTheDocument();
    expect(inRow.getByText('Ana, Bruno, Carla e mais 3')).toBeInTheDocument();
    expect(inRow.getByText('3 quedas · 1 coletiva')).toBeInTheDocument();
    // Diego, Ana e Carla pelo computador; Bruno e Gustavo pelo celular; Eduardo, não se sabe.
    expect(inRow.getByTitle('3 pelo computador · 2 pelo celular')).toHaveTextContent(
      '3 pelo computador, 2 pelo celular',
    );
  });

  it('diz a saúde de cada reunião', async () => {
    mockFetch({ history: week });
    renderPage();
    expect(await screen.findByText('3 quedas · 1 coletiva')).toBeInTheDocument();
    expect(screen.getByText('1 queda')).toBeInTheDocument();
    expect(screen.getByText('sem quedas')).toBeInTheDocument();
  });

  it('mostra o histórico com duração e pico', async () => {
    mockFetch({
      history: [
        meeting({
          id: 's1',
          startedAt: '2026-08-30T12:00:00.000Z',
          endedAt: '2026-08-30T13:08:00.000Z',
          durationMinutes: 68,
          peakParticipants: 3,
          participations: [participation({ identity: 'u1', name: 'Ana' })],
        }),
      ],
    });
    renderPage();
    expect(await screen.findByText('1 h 8 min · pico de 3')).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });

  it('abre a lista de participantes com aparelho, horário e quedas de cada um', async () => {
    const user = userEvent.setup();
    mockFetch({ history: week });
    renderPage();
    const toggle = await screen.findByRole('button', { name: /^Participantes de Daily do time/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: /Bruno Lima/ })).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Ocultar participantes');
    const list = screen.getByRole('list', { name: /^Participantes de Daily do time/ });
    const bruno = within(list)
      .getByRole('link', { name: /Bruno Lima/ })
      .closest('li') as HTMLElement;
    expect(within(bruno).getByTitle('pelo celular')).toBeInTheDocument();
    expect(within(bruno).getByText('2 quedas')).toBeInTheDocument();
    expect(within(bruno).getByText('09:01–09:47')).toBeInTheDocument();
    const ana = within(list)
      .getByRole('link', { name: /Ana Ribeiro/ })
      .closest('li') as HTMLElement;
    expect(within(ana).getByTitle('pelo computador')).toBeInTheDocument();
    expect(within(ana).getByText('1 queda')).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('list', { name: /^Participantes de Daily do time/ }),
    ).not.toBeInTheDocument();
  });

  it('marca convidado como nome não verificado', async () => {
    // Sem isto o painel afirmaria que "Carla Souza" esteve na reunião, quando o
    // que se sabe é que alguém digitou "Carla Souza".
    const user = userEvent.setup();
    mockFetch({ history: week });
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: /^Participantes de Daily do time/ }),
    );
    const carla = screen.getByRole('link', { name: /Carla Souza/ });
    expect(within(carla).getByTitle(/nome não verificado/i)).toBeInTheDocument();
  });

  it('marca participação encerrada por reconciliação', async () => {
    // O registro foi inferido, não observado — a auditoria precisa distinguir.
    const user = userEvent.setup();
    mockFetch({
      history: [
        meeting({
          id: 's1',
          participations: [participation({ identity: 'u1', name: 'Ana', closedBy: 'RECONCILED' })],
        }),
      ],
    });
    renderPage();
    await user.click(await screen.findByRole('button', { name: /^Participantes/ }));
    expect(screen.getByTitle(/saída inferida/i)).toHaveTextContent('inferido');
  });

  it('no histórico, o nome leva ao detalhe de conexão da pessoa naquela reunião', async () => {
    const user = userEvent.setup();
    mockFetch({
      history: [
        meeting({
          id: 's1',
          participations: [
            participation({ identity: 'guest:x', name: 'Visitante', isGuest: true }),
          ],
        }),
      ],
    });
    renderPage();
    await user.click(await screen.findByRole('button', { name: /^Participantes/ }));

    expect(screen.getByRole('link', { name: /Visitante/ })).toHaveAttribute(
      'href',
      '/connections/RM_hist/guest%3Ax',
    );
  });

  it('no histórico, o nome da sala leva à reunião inteira', async () => {
    mockFetch({ history: [meeting({ id: 's1' }), daily] });
    renderPage();

    expect(await screen.findByRole('link', { name: 'abc-defg-hij' })).toHaveAttribute(
      'href',
      '/meetings/RM_hist',
    );
    expect(screen.getByRole('link', { name: /Daily do time/ })).toHaveAttribute(
      'href',
      '/meetings/RM_daily',
    );
  });

  it('avisa quando ainda não há reunião registrada, sem oferecer dias anteriores', async () => {
    mockFetch({});
    renderPage();
    expect(await screen.findByText('Nenhuma reunião registrada ainda.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Carregar dias anteriores' }),
    ).not.toBeInTheDocument();
  });
});

describe('DashboardPage — filtros do histórico', () => {
  it('busca a sala pelo nome ou pelo código', async () => {
    const user = userEvent.setup();
    mockFetch({ history: week });
    renderPage();
    await screen.findByText('Daily do time');
    const search = screen.getByLabelText('Sala');

    await user.type(search, 'revisao');
    expect(screen.getByText('Revisão de sprint')).toBeInTheDocument();
    expect(screen.queryByText('Daily do time')).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'zxc-vbnm');
    expect(screen.getByText('Entrevista — produto')).toBeInTheDocument();
    expect(screen.queryByText('Revisão de sprint')).not.toBeInTheDocument();
  });

  it('"Só com quedas" esconde as reuniões sem queda e avisa no dia que ficou vazio', async () => {
    const user = userEvent.setup();
    mockFetch({ history: [...week, oldTriage] });
    renderPage();
    const only = await screen.findByRole('button', { name: 'Só com quedas' });
    expect(only).toHaveAttribute('aria-pressed', 'false');

    await user.click(only);

    expect(only).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Entrevista — produto')).not.toBeInTheDocument();
    expect(screen.getByText('Daily do time')).toBeInTheDocument();
    expect(screen.getByText('Revisão de sprint')).toBeInTheDocument();
    // O dia continua, com a contagem dele, para não parecer que não houve reunião.
    expect(screen.getByRole('heading', { name: /terça, 6 de outubro/ })).toHaveTextContent(
      '1 reunião',
    );
    expect(screen.getByText('Nenhuma reunião deste dia para estes filtros.')).toBeInTheDocument();
  });

  it('filtra pelo intervalo de datas', async () => {
    const user = userEvent.setup();
    mockFetch({ history: [...week, oldTriage] });
    renderPage();
    await screen.findByText('Daily do time');

    await user.type(screen.getByLabelText('De'), '2026-10-08');
    expect(screen.queryByRole('heading', { name: /terça, 6 de outubro/ })).not.toBeInTheDocument();
    expect(screen.getByText('Revisão de sprint')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Até'), '2026-10-08');
    expect(screen.queryByText('Daily do time')).not.toBeInTheDocument();
    expect(screen.getByText('Revisão de sprint')).toBeInTheDocument();
  });

  it('"Limpar filtros" só aparece com filtro ativo, e limpa todos', async () => {
    const user = userEvent.setup();
    mockFetch({ history: week });
    renderPage();
    await screen.findByText('Daily do time');
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Sala'), 'nada-disso');
    await user.click(screen.getByRole('button', { name: 'Só com quedas' }));
    expect(screen.getByText('Nenhuma reunião encontrada para estes filtros.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(screen.getByLabelText('Sala')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Só com quedas' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText('Daily do time')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
  });
});

describe('DashboardPage — dias anteriores', () => {
  it('pede as reuniões de antes da mais antiga carregada e as acrescenta', async () => {
    const user = userEvent.setup();
    const fetch = mockFetch({ history: week, older: [oldTriage] });
    renderPage();
    await screen.findByText('Daily do time');

    await user.click(screen.getByRole('button', { name: 'Carregar dias anteriores' }));

    expect(await screen.findByText('Suporte — triagem')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      `/api/admin/history?before=${encodeURIComponent(review.startedAt)}`,
      expect.anything(),
    );
    // O que já estava continua lá.
    expect(screen.getByText('Daily do time')).toBeInTheDocument();
  });

  it('o botão some quando não vem mais nada', async () => {
    const user = userEvent.setup();
    mockFetch({ history: week, older: [] });
    renderPage();
    await screen.findByText('Daily do time');

    await user.click(screen.getByRole('button', { name: 'Carregar dias anteriores' }));

    expect(await screen.findByText('Não há reuniões anteriores.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Carregar dias anteriores' }),
    ).not.toBeInTheDocument();
  });
});
