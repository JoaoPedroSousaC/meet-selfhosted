import { describe, expect, it } from 'vitest';
import { emptySample } from '@meet/shared';
import { computePath, computeSample, type Snapshot, type StatEntry } from './stats';

const pair: StatEntry = {
  id: 'CP1',
  type: 'candidate-pair',
  nominated: true,
  state: 'succeeded',
  currentRoundTripTime: 0.042,
  availableOutgoingBitrate: 1_500_000,
  localCandidateId: 'LC1',
};
const candidate: StatEntry = {
  id: 'LC1',
  type: 'local-candidate',
  candidateType: 'srflx',
  protocol: 'udp',
};

type Counters = {
  mic: number;
  camHigh: number;
  camLow: number;
  audioIn: number;
  audioPackets: number;
  audioLost: number;
  concealed: number;
  samplesIn: number;
  videoIn: number;
  videoPackets: number;
  videoLost: number;
  freezes: number;
  frozenSeconds: number;
};

const T0: Counters = {
  mic: 10_000,
  camHigh: 100_000,
  camLow: 20_000,
  audioIn: 5_000,
  audioPackets: 100,
  audioLost: 0,
  concealed: 0,
  samplesIn: 48_000,
  videoIn: 200_000,
  videoPackets: 400,
  videoLost: 2,
  freezes: 0,
  frozenSeconds: 0,
};

// 10 s depois.
const T1: Counters = {
  mic: 22_500,
  camHigh: 350_000,
  camLow: 32_500,
  audioIn: 30_000,
  audioPackets: 590,
  audioLost: 10,
  concealed: 4_800,
  samplesIn: 528_000,
  videoIn: 1_200_000,
  videoPackets: 1_390,
  videoLost: 12,
  freezes: 2,
  frozenSeconds: 1.5,
};

function snapshot(at: number, c: Counters): Snapshot {
  return {
    at,
    local: [
      {
        source: 'microphone',
        stats: [
          { id: 'OA', type: 'outbound-rtp', kind: 'audio', bytesSent: c.mic },
          { id: 'MS', type: 'media-source', kind: 'audio', audioLevel: 0.2 },
          pair,
          candidate,
        ],
      },
      {
        source: 'camera',
        stats: [
          {
            id: 'OVh',
            type: 'outbound-rtp',
            kind: 'video',
            bytesSent: c.camHigh,
            frameWidth: 1280,
            frameHeight: 720,
            framesPerSecond: 30,
            qualityLimitationReason: 'none',
          },
          {
            id: 'OVl',
            type: 'outbound-rtp',
            kind: 'video',
            bytesSent: c.camLow,
            frameWidth: 320,
            frameHeight: 180,
            framesPerSecond: 15,
            qualityLimitationReason: 'none',
          },
          { id: 'RI', type: 'remote-inbound-rtp', kind: 'video', fractionLost: 0.02, roundTripTime: 0.05 },
          pair,
          candidate,
        ],
      },
    ],
    remote: [
      {
        kind: 'audio',
        stats: [
          {
            id: 'IA',
            type: 'inbound-rtp',
            kind: 'audio',
            bytesReceived: c.audioIn,
            packetsReceived: c.audioPackets,
            packetsLost: c.audioLost,
            jitter: 0.012,
            concealedSamples: c.concealed,
            totalSamplesReceived: c.samplesIn,
          },
        ],
      },
      {
        kind: 'video',
        stats: [
          {
            id: 'IV',
            type: 'inbound-rtp',
            kind: 'video',
            bytesReceived: c.videoIn,
            packetsReceived: c.videoPackets,
            packetsLost: c.videoLost,
            freezeCount: c.freezes,
            totalFreezesDuration: c.frozenSeconds,
          },
        ],
      },
    ],
  };
}

function entry(snap: Snapshot, id: string): StatEntry {
  const found = [...snap.local, ...snap.remote].flatMap((t) => t.stats).find((s) => s.id === id);
  if (!found) throw new Error(`entrada ${id} não existe no exemplo`);
  return found;
}

const AT = Date.parse('2026-10-01T15:00:00.000Z');

describe('computeSample', () => {
  it('calcula a amostra inteira a partir de duas leituras', () => {
    const sample = computeSample(snapshot(AT, T0), snapshot(AT + 10_000, T1), 's1', 'good');

    expect(sample).toEqual({
      id: 's1',
      at: '2026-10-01T15:00:10.000Z',
      quality: 'good',
      rttMs: 42,
      availableOutKbps: 1500,
      // (12.500 + 250.000 + 12.500) bytes em 10 s
      sendKbps: 220,
      // (25.000 + 1.000.000) bytes em 10 s
      recvKbps: 820,
      upLossPct: 2,
      // 20 perdidos em 1.500 esperados
      downLossPct: 1.3,
      jitterMs: 12,
      micLevel: 0.2,
      // 4.800 amostras inventadas em 480.000
      audioConcealedPct: 1,
      camWidth: 1280,
      camHeight: 720,
      camFps: 30,
      limitation: 'none',
      screenWidth: null,
      screenHeight: null,
      screenFps: null,
      freezeCount: 2,
      freezeMs: 1500,
    });
  });

  it('na primeira leitura não inventa taxa: só o que é instantâneo', () => {
    const sample = computeSample(null, snapshot(AT, T0), 's1', 'good');

    expect(sample.sendKbps).toBeNull();
    expect(sample.recvKbps).toBeNull();
    expect(sample.downLossPct).toBeNull();
    expect(sample.audioConcealedPct).toBeNull();
    expect(sample.freezeCount).toBeNull();
    expect(sample.rttMs).toBe(42);
    expect(sample.camWidth).toBe(1280);
    expect(sample.micLevel).toBe(0.2);
  });

  it('sem estatística nenhuma, tudo é nulo', () => {
    const empty: Snapshot = { at: AT, local: [], remote: [] };
    expect(computeSample(empty, { ...empty, at: AT + 10_000 }, 's1', null)).toEqual(
      emptySample('s1', '2026-10-01T15:00:10.000Z'),
    );
  });

  it('navegador que não informa um campo dá nulo, nunca NaN', () => {
    // Firefox e Safari omitem várias destas. Um NaN aqui faria a API recusar
    // o lote inteiro.
    const bare = (at: number, bytes: number): Snapshot => ({
      at,
      local: [{ source: 'camera', stats: [{ id: 'OV', type: 'outbound-rtp', bytesSent: bytes }] }],
      remote: [{ kind: 'audio', stats: [{ id: 'IA', type: 'inbound-rtp', kind: 'audio' }] }],
    });

    const sample = computeSample(bare(AT, 1000), bare(AT + 10_000, 26_000), 's1', null);

    expect(sample.sendKbps).toBe(20);
    expect(sample.camWidth).toBeNull();
    expect(sample.limitation).toBeNull();
    expect(sample.rttMs).toBeNull();
    expect(sample.downLossPct).toBeNull();
    expect(sample.jitterMs).toBeNull();
    const numbers = Object.values(sample).filter((v): v is number => typeof v === 'number');
    expect(numbers.every((n) => Number.isFinite(n))).toBe(true);
  });

  it('contador que zerou é ignorado, não vira número negativo', () => {
    // Acontece quando a faixa é recriada (troca de aparelho, reconexão).
    const before = snapshot(AT, T1);
    const after = snapshot(AT + 10_000, T0);
    const sample = computeSample(before, after, 's1', null);

    expect(sample.sendKbps).toBeNull();
    expect(sample.recvKbps).toBeNull();
    expect(sample.freezeCount).toBeNull();
  });

  it('faixa nova não conta os bytes acumulados antes dela aparecer', () => {
    const before: Snapshot = { at: AT, local: [], remote: [] };
    const sample = computeSample(before, snapshot(AT + 10_000, T1), 's1', null);
    expect(sample.sendKbps).toBeNull();
  });

  it('reporta a camada mais alta que está de fato saindo', () => {
    // Com a rede ruim o navegador desliga a camada de 720p: sobra a de 180p.
    const now = snapshot(AT + 10_000, T1);
    const high = entry(now, 'OVh');
    delete high['frameWidth'];
    delete high['frameHeight'];

    const sample = computeSample(snapshot(AT, T0), now, 's1', null);

    expect(sample.camWidth).toBe(320);
    expect(sample.camHeight).toBe(180);
    expect(sample.camFps).toBe(15);
  });

  it('diz quando a câmera está limitada por CPU', () => {
    const now = snapshot(AT + 10_000, T1);
    entry(now, 'OVh')['qualityLimitationReason'] = 'cpu';
    expect(computeSample(snapshot(AT, T0), now, 's1', null).limitation).toBe('cpu');
  });

  it('motivo de limitação desconhecido vira nulo', () => {
    const now = snapshot(AT + 10_000, T1);
    entry(now, 'OVh')['qualityLimitationReason'] = 'novidade-do-navegador';
    expect(computeSample(snapshot(AT, T0), now, 's1', null).limitation).toBeNull();
  });

  it('mede a apresentação em separado da câmera', () => {
    const now = snapshot(AT + 10_000, T1);
    now.local.push({
      source: 'screen',
      stats: [
        {
          id: 'OS',
          type: 'outbound-rtp',
          kind: 'video',
          bytesSent: 1,
          frameWidth: 2560,
          frameHeight: 1440,
          framesPerSecond: 14.6,
        },
      ],
    });

    const sample = computeSample(snapshot(AT, T0), now, 's1', null);

    expect([sample.screenWidth, sample.screenHeight, sample.screenFps]).toEqual([2560, 1440, 15]);
    expect(sample.camWidth).toBe(1280);
  });

  it('sem par de candidatos, usa o RTT que o SFU reporta', () => {
    const now = snapshot(AT + 10_000, T1);
    for (const track of now.local) {
      track.stats = track.stats.filter((s) => s.type !== 'candidate-pair');
    }
    const sample = computeSample(snapshot(AT, T0), now, 's1', null);
    expect(sample.rttMs).toBe(50);
    expect(sample.availableOutKbps).toBeNull();
  });
});

describe('computePath', () => {
  function withCandidate(over: Record<string, unknown>): Snapshot {
    return {
      at: AT,
      local: [{ source: 'microphone', stats: [pair, { ...candidate, ...over }] }],
      remote: [],
    };
  }

  it('UDP direto', () => {
    expect(computePath(withCandidate({}))).toBe('udp');
  });

  it('TCP', () => {
    expect(computePath(withCandidate({ protocol: 'tcp' }))).toBe('tcp');
  });

  it('relay vence o protocolo', () => {
    expect(computePath(withCandidate({ candidateType: 'relay', protocol: 'udp' }))).toBe('relay');
  });

  it('usa o par indicado pelo transporte quando há mais de um', () => {
    const other: StatEntry = { ...pair, id: 'CP2', localCandidateId: 'LC2' };
    const tcp: StatEntry = { id: 'LC2', type: 'local-candidate', candidateType: 'host', protocol: 'tcp' };
    const snap: Snapshot = {
      at: AT,
      local: [
        {
          source: 'microphone',
          stats: [
            pair,
            candidate,
            other,
            tcp,
            { id: 'T1', type: 'transport', selectedCandidatePairId: 'CP2' },
          ],
        },
      ],
      remote: [],
    };
    expect(computePath(snap)).toBe('tcp');
  });

  it('olha a conexão de recebimento quando a pessoa não publica nada', () => {
    const snap: Snapshot = {
      at: AT,
      local: [],
      remote: [{ kind: 'audio', stats: [pair, candidate] }],
    };
    expect(computePath(snap)).toBe('udp');
  });

  it('nulo quando ainda não há conexão', () => {
    expect(computePath({ at: AT, local: [], remote: [] })).toBeNull();
  });
});
