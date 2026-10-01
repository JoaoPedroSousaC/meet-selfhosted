import { buildLanes, detectIncidents, type Lane, type TimelineEventInput } from './meeting-timeline';

const T0 = Date.parse('2026-10-01T14:00:00.000Z');
const at = (second: number): Date => new Date(T0 + second * 1000);
const END = at(3600);

function presence(identity: string, from: number, to: number | null) {
  return { identity, name: `Nome de ${identity}`, joinedAt: at(from), leftAt: to === null ? null : at(to) };
}

function event(identity: string, type: string, second: number, data: unknown = {}): TimelineEventInput {
  return { identity, name: `Nome de ${identity}`, type, data, occurredAt: at(second) };
}

function lane(identity: string, from: number, to: number, drops: Array<[number, number]> = []): Lane {
  return {
    identity,
    name: identity,
    isGuest: false,
    presence: [{ from: at(from), to: at(to) }],
    drops: drops.map(([a, b]) => ({ from: at(a), to: at(b) })),
    unstable: [],
  };
}

describe('buildLanes', () => {
  it('monta a presença pelas participações, e quem ainda está na sala vai até o fim', () => {
    const [ana, visitante] = buildLanes(
      [presence('u-ana', 0, null), presence('guest:abc', 60, 600)],
      [],
      END,
    );

    expect(ana?.presence).toEqual([{ from: at(0), to: END }]);
    expect(visitante).toMatchObject({ identity: 'guest:abc', isGuest: true });
    expect(visitante?.presence).toEqual([{ from: at(60), to: at(600) }]);
  });

  it('junta numa faixa só quem saiu e voltou, na ordem de entrada', () => {
    const lanes = buildLanes(
      [presence('u-bruno', 30, null), presence('u-ana', 0, 100), presence('u-ana', 200, null)],
      [],
      END,
    );

    expect(lanes.map((l) => l.identity)).toEqual(['u-ana', 'u-bruno']);
    expect(lanes[0]?.presence).toHaveLength(2);
  });

  it('marca a queda de "reconectando" até "reconectou"', () => {
    const [ana] = buildLanes(
      [presence('u-ana', 0, null)],
      [event('u-ana', 'reconnecting', 100), event('u-ana', 'reconnected', 112)],
      END,
    );
    expect(ana?.drops).toEqual([{ from: at(100), to: at(112) }]);
  });

  it('rede caída e SFU reconectando ao mesmo tempo são uma queda só', () => {
    const [ana] = buildLanes(
      [presence('u-ana', 0, null)],
      [
        event('u-ana', 'network_offline', 100),
        event('u-ana', 'reconnecting', 105),
        event('u-ana', 'network_online', 120),
        event('u-ana', 'reconnected', 125),
      ],
      END,
    );
    expect(ana?.drops).toEqual([{ from: at(100), to: at(125) }]);
  });

  it('queda que nunca voltou termina quando a pessoa saiu', () => {
    const [ana] = buildLanes(
      [presence('u-ana', 0, 400)],
      [event('u-ana', 'reconnecting', 300)],
      END,
    );
    expect(ana?.drops).toEqual([{ from: at(300), to: at(400) }]);
  });

  it('queda ainda aberta numa reunião em andamento vai até agora', () => {
    const [ana] = buildLanes([presence('u-ana', 0, null)], [event('u-ana', 'reconnecting', 3000)], END);
    expect(ana?.drops).toEqual([{ from: at(3000), to: END }]);
  });

  it('uma entrada nova encerra a queda que ficou pendurada', () => {
    const [ana] = buildLanes(
      [presence('u-ana', 0, null)],
      [event('u-ana', 'reconnecting', 100), event('u-ana', 'client_info', 160)],
      END,
    );
    expect(ana?.drops).toEqual([{ from: at(100), to: at(160) }]);
  });

  it('marca a qualidade instável até ela melhorar', () => {
    const [ana] = buildLanes(
      [presence('u-ana', 0, null)],
      [
        event('u-ana', 'quality_changed', 100, { quality: 'poor' }),
        event('u-ana', 'quality_changed', 110, { quality: 'lost' }),
        event('u-ana', 'quality_changed', 150, { quality: 'good' }),
        event('u-ana', 'quality_changed', 3000, { quality: 'poor' }),
      ],
      END,
    );
    expect(ana?.unstable).toEqual([
      { from: at(100), to: at(150) },
      { from: at(3000), to: END },
    ]);
  });

  it('sem participação registrada, a presença vem dos próprios eventos', () => {
    // O webhook de entrada pode se perder; a telemetria ainda diz quando a
    // pessoa esteve lá.
    const [ana] = buildLanes(
      [],
      [event('u-ana', 'client_info', 50), event('u-ana', 'disconnected', 900)],
      END,
    );
    expect(ana?.presence).toEqual([{ from: at(50), to: at(900) }]);
  });

  it('ignora dado malformado em vez de quebrar', () => {
    const [ana] = buildLanes(
      [presence('u-ana', 0, null)],
      [event('u-ana', 'quality_changed', 100, null), event('u-ana', 'quality_changed', 110, ['x'])],
      END,
    );
    expect(ana?.unstable).toEqual([]);
  });
});

describe('detectIncidents', () => {
  it('quedas de metade da sala no mesmo minuto são uma queda coletiva', () => {
    const incidents = detectIncidents([
      lane('a', 0, 3600, [[100, 112]]),
      lane('b', 0, 3600, [[130, 150]]),
      lane('c', 0, 3600),
    ]);

    expect(incidents).toEqual([
      { kind: 'coletiva', from: at(100), to: at(150), identities: ['a', 'b'], present: 3 },
    ]);
  });

  it('poucas pessoas de uma sala cheia caindo juntas não é coletiva', () => {
    const incidents = detectIncidents([
      lane('a', 0, 3600, [[100, 110]]),
      lane('b', 0, 3600, [[120, 130]]),
      lane('c', 0, 3600),
      lane('d', 0, 3600),
      lane('e', 0, 3600),
    ]);

    expect(incidents.map((i) => [i.kind, i.identities])).toEqual([
      ['individual', ['a']],
      ['individual', ['b']],
    ]);
  });

  it('quedas a mais de 60 s uma da outra não se juntam', () => {
    const incidents = detectIncidents([
      lane('a', 0, 3600, [[100, 110]]),
      lane('b', 0, 3600, [[170, 180]]),
    ]);
    expect(incidents.map((i) => i.kind)).toEqual(['individual', 'individual']);
  });

  it('a mesma pessoa caindo duas vezes não vira coletiva', () => {
    const incidents = detectIncidents([
      lane('a', 0, 3600, [
        [100, 105],
        [120, 125],
      ]),
      lane('b', 0, 3600),
    ]);
    expect(incidents.map((i) => i.kind)).toEqual(['individual', 'individual']);
  });

  it('conta como presente só quem estava na sala naquele instante', () => {
    // c já tinha saído: a sala tinha 2 pessoas, e as 2 caíram.
    const incidents = detectIncidents([
      lane('a', 0, 3600, [[1000, 1010]]),
      lane('b', 0, 3600, [[1020, 1030]]),
      lane('c', 0, 500),
    ]);
    expect(incidents).toEqual([
      { kind: 'coletiva', from: at(1000), to: at(1030), identities: ['a', 'b'], present: 2 },
    ]);
  });

  it('sem quedas, sem ocorrências', () => {
    expect(detectIncidents([lane('a', 0, 3600)])).toEqual([]);
  });
});
