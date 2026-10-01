import { Injectable } from '@nestjs/common';
import { LivekitService } from '../livekit/livekit.service';

/** Quanto tempo a lista de uma sala vale para quem já está nela. */
const CACHE_MS = 15_000;
/** Intervalo mínimo entre consultas ao SFU por sala, mesmo com recusas seguidas. */
const MIN_REFRESH_MS = 2_000;
/** Quem esteve na sala há pouco ainda pode entregar os últimos lotes. */
const GRACE_MS = 2 * 60_000;
const PRUNE_ABOVE = 5_000;

type RoomSnapshot = { sid: string | null; identities: Set<string>; at: number };

/**
 * Só aceita telemetria de quem está de fato na reunião.
 *
 * O token de telemetria do convidado sai sem sessão, então ter um token não
 * prova nada: alguém com o link poderia gerar tokens em série e escrever sem
 * limite numa tabela que nunca é apagada. Exigir presença no SFU amarra a
 * escrita ao teto de participantes da sala — e confere de brinde que o
 * `roomSid` do lote é o da reunião em andamento.
 */
@Injectable()
export class PresenceService {
  private readonly rooms = new Map<string, RoomSnapshot>();
  private readonly lastSeen = new Map<string, number>();

  constructor(private readonly livekit: LivekitService) {}

  async isPresent(room: string, roomSid: string, identity: string, now = Date.now()): Promise<boolean> {
    const key = `${roomSid}|${identity}`;
    let snapshot = this.rooms.get(room);

    const confirmed = (s: RoomSnapshot | undefined): boolean =>
      s !== undefined && s.sid === roomSid && s.identities.has(identity);

    // Lista recente que já confirma a pessoa: nada a consultar. Qualquer outro
    // caso (lista velha, ou pessoa que ainda não aparece nela, como quem acabou
    // de entrar) consulta de novo — mas no máximo a cada MIN_REFRESH_MS.
    const fresh = snapshot !== undefined && now - snapshot.at < CACHE_MS;
    if (!(fresh && confirmed(snapshot)) && (!snapshot || now - snapshot.at >= MIN_REFRESH_MS)) {
      snapshot = await this.load(room, now);
    }

    if (confirmed(snapshot)) {
      this.remember(key, now);
      return true;
    }
    const seen = this.lastSeen.get(key);
    return seen !== undefined && now - seen <= GRACE_MS;
  }

  private async load(room: string, now: number): Promise<RoomSnapshot> {
    const [found] = await this.livekit.listRooms([room]);
    const participants = found ? await this.livekit.listParticipants(room) : [];
    const snapshot: RoomSnapshot = {
      sid: found?.sid ?? null,
      identities: new Set(participants.map((p) => p.identity)),
      at: now,
    };
    this.rooms.set(room, snapshot);
    return snapshot;
  }

  private remember(key: string, now: number): void {
    this.lastSeen.set(key, now);
    if (this.lastSeen.size <= PRUNE_ABOVE) return;
    for (const [k, at] of this.lastSeen) {
      if (now - at > GRACE_MS) this.lastSeen.delete(k);
    }
  }
}
