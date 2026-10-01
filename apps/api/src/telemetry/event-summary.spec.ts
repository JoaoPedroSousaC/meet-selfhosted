import { summarizeEvents, type StoredEvent } from './event-summary';

const BASE = Date.parse('2026-10-01T15:00:00.000Z');

function event(type: string, data: unknown, second: number): StoredEvent {
  const at = new Date(BASE + second * 1000);
  return { type, data, occurredAt: at, receivedAt: at };
}

describe('summarizeEvents', () => {
  it('sem eventos, não sabe de nada', () => {
    expect(summarizeEvents([])).toEqual({
      devices: { microphone: null, camera: null, speaker: null },
      drops: 0,
      path: null,
      client: null,
      lastConnectivity: null,
      lastQuality: null,
      lastReceivedAt: null,
    });
  });

  it('fica com o último aparelho de cada tipo', () => {
    const summary = summarizeEvents([
      event('device_changed', { kind: 'microphone', from: null, to: 'c3po' }, 0),
      event('device_changed', { kind: 'camera', from: null, to: 'FaceTime HD' }, 1),
      event('device_changed', { kind: 'microphone', from: 'c3po', to: 'xpto' }, 2),
    ]);
    expect(summary.devices).toEqual({ microphone: 'xpto', camera: 'FaceTime HD', speaker: null });
  });

  it('aparelho removido deixa de ser o aparelho em uso', () => {
    const summary = summarizeEvents([
      event('device_changed', { kind: 'microphone', from: null, to: 'c3po' }, 0),
      event('device_lost', { kind: 'microphone', name: 'c3po' }, 1),
    ]);
    expect(summary.devices.microphone).toBeNull();
  });

  it('conta uma queda por reconnecting', () => {
    const summary = summarizeEvents([
      event('reconnecting', {}, 0),
      event('reconnected', { durationMs: 8000 }, 8),
      event('network_offline', {}, 20),
      event('reconnecting', {}, 21),
    ]);
    // network_offline não conta de novo: a mesma queda dispara os dois.
    expect(summary.drops).toBe(2);
    expect(summary.lastConnectivity).toBe('reconnecting');
  });

  it('uma nova entrada encerra a queda anterior', () => {
    // A reconexão falhou, o SDK desistiu e a pessoa recarregou a página: a
    // sessão nova não pode herdar o "reconectando" da antiga.
    const summary = summarizeEvents([
      event('reconnecting', {}, 0),
      event('disconnected', { reason: 'SIGNAL_CLOSE' }, 30),
      event('client_info', { browser: 'Chrome 126' }, 40),
    ]);
    expect(summary.lastConnectivity).toBeNull();
    expect(summary.drops).toBe(1);
  });

  it('guarda o caminho, a qualidade e o ambiente mais recentes', () => {
    const summary = summarizeEvents([
      event('client_info', { browser: 'Chrome 126', os: 'macOS', mobile: false }, 0),
      event('path_changed', { from: null, to: 'udp' }, 1),
      event('quality_changed', { quality: 'good' }, 2),
      event('path_changed', { from: 'udp', to: 'relay' }, 3),
      event('quality_changed', { quality: 'poor' }, 4),
    ]);
    expect(summary.client).toEqual({ browser: 'Chrome 126', os: 'macOS', mobile: false });
    expect(summary.path).toBe('relay');
    expect(summary.lastQuality).toBe('poor');
  });

  it('informa quando chegou o reporte mais recente', () => {
    const summary = summarizeEvents([event('reconnecting', {}, 0), event('reconnected', {}, 9)]);
    expect(summary.lastReceivedAt).toEqual(new Date(BASE + 9000));
  });

  it('ignora dado malformado em vez de quebrar', () => {
    // A coluna é JSON livre: o painel não pode cair por causa de uma linha.
    const summary = summarizeEvents([
      event('device_changed', null, 0),
      event('device_changed', ['x'], 1),
      event('device_changed', { kind: 'geladeira', to: 'Brastemp' }, 2),
      event('device_changed', { kind: 'microphone', to: 42 }, 3),
    ]);
    expect(summary.devices).toEqual({ microphone: null, camera: null, speaker: null });
  });
});
