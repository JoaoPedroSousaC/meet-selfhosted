import { isGuest } from '@meet/shared';
import { eventFields } from './event-summary';

export type Interval = { from: Date; to: Date };

export type PresenceInput = {
  identity: string;
  name: string;
  joinedAt: Date;
  leftAt: Date | null;
};

export type TimelineEventInput = {
  identity: string;
  name: string;
  type: string;
  data: unknown;
  occurredAt: Date;
};

/** Uma pessoa na reunião: quando esteve, quando caiu, quando ficou instável. */
export type Lane = {
  identity: string;
  name: string;
  isGuest: boolean;
  presence: Interval[];
  drops: Interval[];
  unstable: Interval[];
};

export type Incident = {
  /** Coletiva: caiu muita gente junto — o problema provavelmente não é de cada um. */
  kind: 'coletiva' | 'individual';
  from: Date;
  to: Date;
  identities: string[];
  /** Quantas pessoas estavam na sala quando começou. */
  present: number;
};

/** Quedas que começam dentro desta janela contam como o mesmo acontecimento. */
export const COLLECTIVE_WINDOW_MS = 60_000;

const UNSTABLE = new Set(['poor', 'lost']);

/**
 * Estado de uma pessoa ao percorrer os eventos dela. A queda fica aberta
 * enquanto o SFU estiver reconectando OU o navegador estiver sem rede: os dois
 * costumam vir juntos, e são uma queda só.
 */
class LaneBuilder {
  readonly drops: Interval[] = [];
  readonly unstable: Interval[] = [];
  private sfuDown = false;
  private netDown = false;
  private dropFrom: Date | null = null;
  private unstableFrom: Date | null = null;

  apply(event: TimelineEventInput): void {
    const at = event.occurredAt;
    switch (event.type) {
      case 'reconnecting':
        this.sfuDown = true;
        this.dropFrom ??= at;
        return;
      case 'network_offline':
        this.netDown = true;
        this.dropFrom ??= at;
        return;
      case 'reconnected':
        this.sfuDown = false;
        if (!this.netDown) this.closeDrop(at);
        return;
      case 'network_online':
        this.netDown = false;
        if (!this.sfuDown) this.closeDrop(at);
        return;
      case 'quality_changed': {
        const quality = eventFields(event.data)['quality'];
        if (typeof quality !== 'string') return;
        if (UNSTABLE.has(quality)) this.unstableFrom ??= at;
        else this.closeUnstable(at);
        return;
      }
      case 'disconnected':
      case 'client_info':
        // Saída, ou entrada nova: o que estava aberto da sessão anterior acaba aqui.
        this.closeAll(at);
        return;
      default:
        return;
    }
  }

  closeAll(at: Date): void {
    this.sfuDown = false;
    this.netDown = false;
    this.closeDrop(at);
    this.closeUnstable(at);
  }

  private closeDrop(at: Date): void {
    if (this.dropFrom && at > this.dropFrom) this.drops.push({ from: this.dropFrom, to: at });
    this.dropFrom = null;
  }

  private closeUnstable(at: Date): void {
    if (this.unstableFrom && at > this.unstableFrom) {
      this.unstable.push({ from: this.unstableFrom, to: at });
    }
    this.unstableFrom = null;
  }
}

/**
 * Uma faixa por pessoa, a partir das participações (webhooks) e dos eventos de
 * telemetria da reunião. Os eventos chegam em ordem de acontecimento; `end` é
 * o fim da reunião, ou agora se ela está em andamento.
 */
export function buildLanes(
  presences: PresenceInput[],
  events: TimelineEventInput[],
  end: Date,
): Lane[] {
  const names = new Map<string, string>();
  const presence = new Map<string, Interval[]>();

  for (const p of [...presences].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())) {
    names.set(p.identity, p.name);
    const list = presence.get(p.identity) ?? [];
    list.push({ from: p.joinedAt, to: p.leftAt ?? end });
    presence.set(p.identity, list);
  }

  const byIdentity = new Map<string, TimelineEventInput[]>();
  for (const event of events) {
    if (!names.has(event.identity)) names.set(event.identity, event.name);
    const list = byIdentity.get(event.identity) ?? [];
    list.push(event);
    byIdentity.set(event.identity, list);
  }

  // Sem participação registrada (o webhook se perdeu), a telemetria ainda diz
  // de quando a quando a pessoa esteve lá.
  for (const [identity, list] of byIdentity) {
    if (presence.has(identity)) continue;
    const first = list[0];
    const last = list.at(-1);
    if (!first || !last) continue;
    // Um evento só não diz até quando: vale até o fim.
    const to = last.occurredAt > first.occurredAt ? last.occurredAt : end;
    presence.set(identity, [{ from: first.occurredAt, to }]);
  }

  const lanes = [...presence.entries()].map(([identity, intervals]): Lane => {
    const builder = new LaneBuilder();
    for (const event of byIdentity.get(identity) ?? []) builder.apply(event);
    // O que ficou aberto termina quando a pessoa saiu — ou agora.
    const lastPresence = intervals.at(-1);
    builder.closeAll(lastPresence ? lastPresence.to : end);

    return {
      identity,
      name: names.get(identity) ?? identity,
      isGuest: isGuest(identity),
      presence: intervals,
      drops: builder.drops,
      unstable: builder.unstable,
    };
  });

  return lanes.sort(
    (a, b) => (a.presence[0]?.from.getTime() ?? 0) - (b.presence[0]?.from.getTime() ?? 0),
  );
}

function presentAt(lanes: Lane[], at: Date): number {
  return lanes.filter((lane) => lane.presence.some((p) => p.from <= at && at <= p.to)).length;
}

/**
 * Junta as quedas que começam a menos de 60 s umas das outras. Quando caiu
 * gente demais junta — ao menos 2 pessoas e ao menos metade de quem estava na
 * sala — é uma queda coletiva: aponta para o servidor ou a rede dele, não para
 * a internet de cada um. O resto são quedas individuais.
 */
export function detectIncidents(lanes: Lane[]): Incident[] {
  const drops = lanes
    .flatMap((lane) => lane.drops.map((drop) => ({ identity: lane.identity, ...drop })))
    .sort((a, b) => a.from.getTime() - b.from.getTime());

  const incidents: Incident[] = [];
  let i = 0;
  while (i < drops.length) {
    const start = drops[i];
    if (!start) break;
    const cluster = [start];
    let j = i + 1;
    for (; j < drops.length; j += 1) {
      const next = drops[j];
      if (!next || next.from.getTime() - start.from.getTime() > COLLECTIVE_WINDOW_MS) break;
      cluster.push(next);
    }

    const identities = [...new Set(cluster.map((d) => d.identity))];
    const present = Math.max(presentAt(lanes, start.from), identities.length);

    if (identities.length >= 2 && identities.length * 2 >= present) {
      incidents.push({
        kind: 'coletiva',
        from: start.from,
        to: new Date(Math.max(...cluster.map((d) => d.to.getTime()))),
        identities,
        present,
      });
    } else {
      for (const drop of cluster) {
        incidents.push({
          kind: 'individual',
          from: drop.from,
          to: drop.to,
          identities: [drop.identity],
          present: presentAt(lanes, drop.from),
        });
      }
    }
    i = j;
  }

  return incidents;
}
