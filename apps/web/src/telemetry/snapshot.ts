import { Track, type Room } from 'livekit-client';
import type { LocalSource, Snapshot, StatEntry } from './stats';

const LOCAL_SOURCES: Partial<Record<Track.Source, LocalSource>> = {
  [Track.Source.Microphone]: 'microphone',
  [Track.Source.Camera]: 'camera',
  [Track.Source.ScreenShare]: 'screen',
};

async function read(track: Track | undefined): Promise<StatEntry[]> {
  if (!track) return [];
  try {
    const report = await track.getRTCStatsReport();
    const entries: StatEntry[] = [];
    report?.forEach((entry: StatEntry) => {
      entries.push(entry);
    });
    return entries;
  } catch {
    // Faixa sendo trocada ou conexão caída: fica sem números neste instante.
    return [];
  }
}

/**
 * Lê as estatísticas de todas as faixas: as que esta pessoa publica e as que
 * ela recebe. Por faixa, e não pela conexão inteira, porque é a API pública
 * do livekit-client — e porque já vem separado por fonte.
 */
export async function takeSnapshot(room: Room, at: number): Promise<Snapshot> {
  const local = await Promise.all(
    room.localParticipant.getTrackPublications().map(async (publication) => ({
      source: LOCAL_SOURCES[publication.source] ?? ('other' as const),
      stats: await read(publication.track),
    })),
  );

  const received = [...room.remoteParticipants.values()]
    .flatMap((participant) => participant.getTrackPublications())
    .filter((publication) => publication.track);

  const remote = await Promise.all(
    received.map(async (publication) => ({
      kind: publication.kind === Track.Kind.Video ? ('video' as const) : ('audio' as const),
      stats: await read(publication.track),
    })),
  );

  return { at, local, remote };
}
