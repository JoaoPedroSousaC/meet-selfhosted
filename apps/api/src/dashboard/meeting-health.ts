import { eventFields } from '../telemetry/event-summary';
import {
  buildLanes,
  detectIncidents,
  type PresenceInput,
  type TimelineEventInput,
} from '../telemetry/meeting-timeline';

export type HealthParticipation = PresenceInput;
export type HealthEvent = TimelineEventInput;

export type ParticipationHealth = {
  drops: number;
  /** Do client_info daquela entrada; null quando ele nunca chegou. */
  mobile: boolean | null;
};

export type MeetingHealth = {
  drops: number;
  collectiveDrops: number;
  /** Na mesma ordem das participações recebidas. */
  participations: ParticipationHealth[];
};

/**
 * Os eventos que a linha do tempo da reunião usa para achar as quedas. A
 * qualidade fica de fora: ela só desenha a faixa de instável, nunca abre nem
 * fecha uma queda.
 */
export const HEALTH_EVENT_TYPES = [
  'reconnecting',
  'reconnected',
  'network_offline',
  'network_online',
  'disconnected',
  'client_info',
];

/**
 * Entrega cada evento à entrada da pessoa que estava aberta quando ele
 * aconteceu: a primeira que ainda não tinha saído. Quem entrou duas vezes tem
 * o aparelho e as quedas de cada vez, e a soma bate com o total dela.
 */
function bucketByParticipation(
  participations: HealthParticipation[],
  events: HealthEvent[],
): HealthEvent[][] {
  const buckets = participations.map((): HealthEvent[] => []);
  const byIdentity = new Map<string, number[]>();
  participations.forEach((p, index) => {
    const list = byIdentity.get(p.identity) ?? [];
    list.push(index);
    byIdentity.set(p.identity, list);
  });
  for (const list of byIdentity.values()) {
    list.sort((a, b) => {
      const pa = participations[a];
      const pb = participations[b];
      return (pa?.joinedAt.getTime() ?? 0) - (pb?.joinedAt.getTime() ?? 0);
    });
  }

  for (const event of events) {
    const list = byIdentity.get(event.identity);
    if (!list) continue;
    const open = list.find((index) => {
      const leftAt = participations[index]?.leftAt;
      return !leftAt || event.occurredAt <= leftAt;
    });
    // Depois da última saída (relógio adiantado, saída inferida cedo): fica
    // com a última entrada, que é a única que pode ter sido.
    const index = open ?? list.at(-1);
    if (index !== undefined) buckets[index]?.push(event);
  }
  return buckets;
}

function mobileOf(events: HealthEvent[]): boolean | null {
  const info = events.filter((e) => e.type === 'client_info').at(-1);
  const mobile = info ? eventFields(info.data)['mobile'] : undefined;
  return typeof mobile === 'boolean' ? mobile : null;
}

function countDrops(events: HealthEvent[]): number {
  // Só reconnecting conta, como no resumo da conexão: uma queda de rede
  // dispara network_offline e reconnecting juntos.
  return events.filter((e) => e.type === 'reconnecting').length;
}

/**
 * O resumo de saúde de uma reunião para o histórico. Espera os eventos em
 * ordem de acontecimento; `end` é o fim da reunião, ou agora se ela segue.
 */
export function meetingHealth(
  participations: HealthParticipation[],
  events: HealthEvent[],
  end: Date,
): MeetingHealth {
  const incidents = detectIncidents(buildLanes(participations, events, end));

  return {
    drops: countDrops(events),
    collectiveDrops: incidents.filter((incident) => incident.kind === 'coletiva').length,
    participations: bucketByParticipation(participations, events).map((bucket) => ({
      drops: countDrops(bucket),
      mobile: mobileOf(bucket),
    })),
  };
}
