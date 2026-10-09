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
      hidden: false,
      publicNetwork: null,
      networkChanges: 0,
    });
  });

  it('fica com a última rede pública e conta as trocas, não a primeira vista', () => {
    const summary = summarizeEvents([
      event('public_network_changed', { from: null, to: '187.45.1.x' }, 0),
      event('public_network_changed', { from: '187.45.1.x', to: '189.12.3.x' }, 60),
      event('public_network_changed', { from: '189.12.3.x', to: '187.45.1.x' }, 120),
    ]);
    expect(summary.publicNetwork).toBe('187.45.1.x');
    expect(summary.networkChanges).toBe(2);
  });

  it('sabe que a tela está fora de vista até ela voltar', () => {
    expect(summarizeEvents([event('page_hidden', {}, 0)]).hidden).toBe(true);
    expect(
      summarizeEvents([event('page_hidden', {}, 0), event('page_visible', {}, 5)]).hidden,
    ).toBe(false);
  });

  it('entrar de novo começa com a tela à vista', () => {
    // Fechar o app em segundo plano não manda page_visible: a próxima entrada
    // não pode herdar a tela escondida da anterior.
    expect(
      summarizeEvents([event('page_hidden', {}, 0), event('client_info', {}, 60)]).hidden,
    ).toBe(false);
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
