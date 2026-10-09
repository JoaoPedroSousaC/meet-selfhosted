import { meetingHealth, type HealthEvent, type HealthParticipation } from './meeting-health';

const START = new Date('2026-10-09T12:00:00.000Z');
const at = (seconds: number): Date => new Date(START.getTime() + seconds * 1000);
const END = at(3600);

function presence(identity: string, from: number, to: number | null): HealthParticipation {
  return {
    identity,
    name: `Nome de ${identity}`,
    joinedAt: at(from),
    leftAt: to === null ? null : at(to),
  };
}

function event(identity: string, type: string, seconds: number, data: unknown = {}): HealthEvent {
  return { identity, name: `Nome de ${identity}`, type, data, occurredAt: at(seconds) };
}

describe('meetingHealth', () => {
  it('conta as quedas da reunião e de cada pessoa', () => {
    const health = meetingHealth(
      [presence('u-ana', 0, 3600), presence('u-bruno', 0, 3600), presence('u-carla', 0, 3600)],
      [
        event('u-ana', 'reconnecting', 100),
        event('u-ana', 'reconnected', 110),
        event('u-ana', 'reconnecting', 900),
        event('u-ana', 'reconnected', 905),
        // Rede e SFU caindo juntos são uma queda só: só reconnecting conta.
        event('u-bruno', 'network_offline', 2000),
        event('u-bruno', 'reconnecting', 2001),
        event('u-bruno', 'network_online', 2010),
        event('u-bruno', 'reconnected', 2011),
      ],
      END,
    );

    expect(health.drops).toBe(3);
    expect(health.participations.map((p) => p.drops)).toEqual([2, 1, 0]);
  });

  it('acha a queda coletiva com a mesma regra da tela da reunião', () => {
    // Dois de três caindo a menos de 60 s um do outro: coletiva. A queda
    // sozinha da Carla, depois, é individual e não entra na conta.
    const health = meetingHealth(
      [presence('u-ana', 0, 3600), presence('u-bruno', 0, 3600), presence('u-carla', 0, 3600)],
      [
        event('u-ana', 'reconnecting', 600),
        event('u-ana', 'reconnected', 612),
        event('u-bruno', 'reconnecting', 630),
        event('u-bruno', 'reconnected', 650),
        event('u-carla', 'reconnecting', 3000),
        event('u-carla', 'reconnected', 3010),
      ],
      END,
    );

    expect(health.drops).toBe(3);
    expect(health.collectiveDrops).toBe(1);
  });

  it('diz se a pessoa entrou pelo celular, pelo client_info dela', () => {
    const health = meetingHealth(
      [presence('u-ana', 0, 3600), presence('u-bruno', 0, 3600), presence('u-carla', 0, 3600)],
      [
        event('u-ana', 'client_info', 1, { browser: 'Safari', mobile: true }),
        event('u-bruno', 'client_info', 2, { browser: 'Chrome', mobile: false }),
        // Carla não mandou client_info: não se sabe.
      ],
      END,
    );

    expect(health.participations.map((p) => p.mobile)).toEqual([true, false, null]);
  });

  it('separa por entrada quando a mesma pessoa entrou duas vezes', () => {
    // Ana caiu de vez no computador e voltou pelo celular: cada entrada tem o
    // seu aparelho e as suas quedas, sem contar em dobro.
    const health = meetingHealth(
      [presence('u-ana', 0, 1000), presence('u-ana', 1200, 3600)],
      [
        event('u-ana', 'client_info', 1, { mobile: false }),
        event('u-ana', 'reconnecting', 500),
        event('u-ana', 'reconnected', 505),
        event('u-ana', 'reconnecting', 990),
        event('u-ana', 'client_info', 1201, { mobile: true }),
        event('u-ana', 'reconnecting', 2000),
        event('u-ana', 'reconnected', 2004),
      ],
      END,
    );

    expect(health.drops).toBe(3);
    expect(health.participations).toEqual([
      { drops: 2, mobile: false },
      { drops: 1, mobile: true },
    ]);
  });

  it('sem eventos, nada de quedas', () => {
    const health = meetingHealth([presence('u-ana', 0, 3600)], [], END);

    expect(health).toEqual({
      drops: 0,
      collectiveDrops: 0,
      participations: [{ drops: 0, mobile: null }],
    });
  });
});
