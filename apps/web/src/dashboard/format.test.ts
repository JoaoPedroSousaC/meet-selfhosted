import { describe, expect, it } from 'vitest';
import type { HistoryMeeting } from './api';
import {
  countLabel,
  dayKey,
  dayLabel,
  devicesOf,
  dropsLabel,
  firstName,
  formatMinutes,
  matchesRoom,
  meetingHealthTag,
  mergeMeetings,
  namesSummary,
  peopleSummary,
  statusMix,
} from './format';

function meeting(overrides: Partial<HistoryMeeting>): HistoryMeeting {
  return {
    id: 'm',
    room: 'abc-defg-hij',
    title: null,
    roomSid: 'RM_x',
    startedAt: '2026-10-09T12:00:00.000Z',
    endedAt: null,
    durationMinutes: null,
    peakParticipants: 0,
    drops: 0,
    collectiveDrops: 0,
    participations: [],
    ...overrides,
  };
}

function participation(
  identity: string,
  name: string,
  mobile: boolean | null = null,
): HistoryMeeting['participations'][number] {
  return {
    identity,
    name,
    isGuest: false,
    joinedAt: '2026-10-09T12:00:00.000Z',
    leftAt: null,
    durationMinutes: null,
    closedBy: null,
    drops: 0,
    mobile,
  };
}

describe('nomes', () => {
  it('fica com o primeiro nome', () => {
    expect(firstName('Ana Ribeiro')).toBe('Ana');
    expect(firstName('  Bruno  ')).toBe('Bruno');
  });

  it('lista até quatro nomes e resume o resto', () => {
    expect(namesSummary([])).toBe('');
    expect(namesSummary(['Ana'])).toBe('Ana');
    expect(namesSummary(['Ana', 'Bruno'])).toBe('Ana e Bruno');
    expect(namesSummary(['Ana', 'Bruno', 'Carla', 'Diego'])).toBe('Ana, Bruno, Carla e Diego');
    expect(namesSummary(['Ana', 'Bruno', 'Carla', 'Diego', 'Eduardo', 'Gustavo'])).toBe(
      'Ana, Bruno, Carla e mais 3',
    );
  });

  it('resume quem participou uma vez só por pessoa, na ordem em que entraram', () => {
    // Bruno caiu e voltou: duas participações, uma pessoa.
    expect(
      peopleSummary([
        participation('u1', 'Ana Ribeiro'),
        participation('u2', 'Bruno Lima'),
        participation('u2', 'Bruno Lima'),
      ]),
    ).toBe('Ana e Bruno');
  });
});

describe('contagens', () => {
  it('flexiona pelo número', () => {
    expect(countLabel(1, 'pessoa', 'pessoas')).toBe('1 pessoa');
    expect(countLabel(4, 'pessoa', 'pessoas')).toBe('4 pessoas');
  });

  it('diz a duração em minutos ou horas', () => {
    expect(formatMinutes(0)).toBe('menos de 1 min');
    expect(formatMinutes(47)).toBe('47 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(72)).toBe('1 h 12 min');
  });

  it('diz as quedas', () => {
    expect(dropsLabel(0)).toBe('sem quedas');
    expect(dropsLabel(1)).toBe('1 queda');
    expect(dropsLabel(3)).toBe('3 quedas');
  });
});

describe('meetingHealthTag', () => {
  it('fica vermelha quando houve queda coletiva', () => {
    expect(meetingHealthTag(3, 1)).toEqual({ label: '3 quedas · 1 coletiva', tone: 'bad' });
    expect(meetingHealthTag(5, 2)).toEqual({ label: '5 quedas · 2 coletivas', tone: 'bad' });
  });

  it('fica âmbar com quedas só individuais', () => {
    expect(meetingHealthTag(1, 0)).toEqual({ label: '1 queda', tone: 'warn' });
  });

  it('fica neutra sem quedas', () => {
    expect(meetingHealthTag(0, 0)).toEqual({ label: 'sem quedas', tone: 'ok' });
  });
});

describe('devicesOf', () => {
  it('conta pessoas pelo computador e pelo celular, sem quem não se sabe', () => {
    expect(
      devicesOf([
        participation('u1', 'Ana', false),
        participation('u2', 'Bruno', true),
        participation('u3', 'Carla', false),
        participation('u3', 'Carla', false),
        participation('u4', 'Diego', null),
      ]),
    ).toEqual({ desktop: 2, mobile: 1 });
  });
});

describe('statusMix', () => {
  it('conta cada status na ordem da gravidade, sem os que não aparecem', () => {
    expect(statusMix(['boa', 'caiu', 'instavel', 'boa'])).toEqual([
      { status: 'caiu', count: 1, label: '1 caiu' },
      { status: 'instavel', count: 1, label: '1 instável' },
      { status: 'boa', count: 2, label: '2 boas' },
    ]);
  });

  it('flexiona cada status', () => {
    expect(
      statusMix([
        'caiu',
        'caiu',
        'segundo-plano',
        'instavel',
        'instavel',
        'boa',
        'sem-telemetria',
      ]).map((m) => m.label),
    ).toEqual(['2 caíram', '1 em segundo plano', '2 instáveis', '1 boa', '1 sem telemetria']);
  });
});

describe('dias', () => {
  // Datas montadas no fuso local: o agrupamento por dia é o do relógio de quem olha.
  const now = new Date(2026, 9, 9, 15, 0);

  it('usa a data local da reunião', () => {
    expect(dayKey(new Date(2026, 9, 9, 0, 5).toISOString())).toBe('2026-10-09');
  });

  it('diz hoje e ontem com o dia da semana e a data', () => {
    expect(dayLabel('2026-10-09', now)).toBe('Hoje · sexta, 9 de outubro');
    expect(dayLabel('2026-10-08', now)).toBe('Ontem · quinta, 8 de outubro');
  });

  it('nos outros dias, só o dia da semana e a data', () => {
    expect(dayLabel('2026-10-06', now)).toBe('terça, 6 de outubro');
    expect(dayLabel('2026-10-04', now)).toBe('domingo, 4 de outubro');
  });

  it('põe o ano quando não é o de agora', () => {
    expect(dayLabel('2025-12-31', now)).toBe('quarta, 31 de dezembro de 2025');
  });

  it('ontem atravessa a virada do mês', () => {
    expect(dayLabel('2026-09-30', new Date(2026, 9, 1, 10, 0))).toBe(
      'Ontem · quarta, 30 de setembro',
    );
  });
});

describe('matchesRoom', () => {
  const daily = meeting({ title: 'Revisão de sprint', room: 'lkj-hgfd-sap' });

  it('acha pelo nome, sem ligar para maiúsculas nem acentos', () => {
    expect(matchesRoom(daily, 'revisao')).toBe(true);
    expect(matchesRoom(daily, 'SPRINT')).toBe(true);
  });

  it('acha pelo código', () => {
    expect(matchesRoom(daily, 'hgfd')).toBe(true);
  });

  it('não acha o que não está lá', () => {
    expect(matchesRoom(daily, 'triagem')).toBe(false);
  });

  it('busca vazia acha tudo', () => {
    expect(matchesRoom(daily, '  ')).toBe(true);
  });
});

describe('mergeMeetings', () => {
  it('junta páginas sem repetir, a mais nova primeiro, com a versão que acabou de chegar', () => {
    const older = meeting({ id: 'a', startedAt: '2026-10-08T12:00:00.000Z' });
    const live = meeting({ id: 'b', startedAt: '2026-10-09T12:00:00.000Z', drops: 0 });
    const updated = { ...live, drops: 2 };
    const fresh = meeting({ id: 'c', startedAt: '2026-10-09T14:00:00.000Z' });

    expect(mergeMeetings([live, older], [fresh, updated])).toEqual([fresh, updated, older]);
  });
});
