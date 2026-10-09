import {
  TELEMETRY_DEVICE_KINDS,
  type TelemetryDeviceKind,
  type TelemetryEventType,
  type TelemetryValue,
} from '@meet/shared';

/** O que o resumo precisa de um evento gravado. `data` é a coluna JSON, crua. */
export type StoredEvent = {
  type: string;
  data: unknown;
  occurredAt: Date;
  receivedAt: Date;
};

export type DeviceSummary = Record<TelemetryDeviceKind, string | null>;

/** O que o navegador diz da rede: tipo (`wifi`, `cellular`…) e classe de velocidade (`4g`). */
export type NetworkSummary = { type: string | null; speed: string | null };

export type EventSummary = {
  devices: DeviceSummary;
  drops: number;
  path: string | null;
  client: Record<string, TelemetryValue> | null;
  lastConnectivity: TelemetryEventType | null;
  lastQuality: string | null;
  lastReceivedAt: Date | null;
  /** A tela saiu de vista (page_hidden) e ainda não voltou. */
  hidden: boolean;
  /** A rede pública mais recente, já mascarada (`187.45.1.x`). */
  publicNetwork: string | null;
  /** Quantas vezes a rede pública mudou — a primeira vista não conta. */
  networkChanges: number;
  /** A rede de agora segundo o navegador; nulo quando ele não informa (Firefox, Safari). */
  network: NetworkSummary | null;
};

const CONNECTIVITY: readonly TelemetryEventType[] = [
  'reconnecting',
  'reconnected',
  'network_offline',
  'network_online',
];

/** A coluna JSON como objeto de campos; qualquer outra coisa vira objeto vazio. */
export function eventFields(data: unknown): Record<string, TelemetryValue> {
  return data !== null && typeof data === 'object' && !Array.isArray(data)
    ? (data as Record<string, TelemetryValue>)
    : {};
}

function text(value: TelemetryValue | undefined): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function network(type: string | null, speed: string | null): NetworkSummary | null {
  return type || speed ? { type, speed } : null;
}

function deviceKind(value: TelemetryValue | undefined): TelemetryDeviceKind | null {
  return TELEMETRY_DEVICE_KINDS.find((kind) => kind === value) ?? null;
}

/**
 * Reduz a linha do tempo de uma pessoa ao que a tela ao vivo mostra: o estado
 * de agora. Espera os eventos em ordem de acontecimento.
 */
export function summarizeEvents(events: StoredEvent[]): EventSummary {
  const summary: EventSummary = {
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
    network: null,
  };

  for (const event of events) {
    const data = eventFields(event.data);

    if (!summary.lastReceivedAt || event.receivedAt > summary.lastReceivedAt) {
      summary.lastReceivedAt = event.receivedAt;
    }
    const connectivity = CONNECTIVITY.find((type) => type === event.type);
    if (connectivity) summary.lastConnectivity = connectivity;

    switch (event.type) {
      case 'reconnecting':
        // Só este conta como queda: uma queda de rede dispara network_offline
        // e reconnecting juntos, e contar os dois dobraria o número.
        summary.drops += 1;
        break;
      case 'client_info':
        summary.client = data;
        // Entrada nova: o que estava pendente da sessão anterior (um
        // "reconectando" que nunca voltou) não vale mais.
        summary.lastConnectivity = null;
        // E começa à vista: fechar o app escondido não avisa a volta.
        summary.hidden = false;
        // A rede também recomeça: o client_info só sabe a velocidade, e o tipo
        // da entrada anterior pode já não valer.
        summary.network = network(null, text(data['network']));
        break;
      case 'disconnected':
        summary.lastConnectivity = null;
        break;
      case 'page_hidden':
        summary.hidden = true;
        break;
      case 'page_visible':
        summary.hidden = false;
        break;
      case 'public_network_changed':
        summary.publicNetwork = text(data['to']);
        if (text(data['from'])) summary.networkChanges += 1;
        break;
      case 'quality_changed':
        summary.lastQuality = text(data['quality']);
        break;
      case 'network_changed':
        summary.network = network(text(data['toType']), text(data['toSpeed']));
        break;
      case 'path_changed':
        summary.path = text(data['to']);
        break;
      case 'device_changed': {
        const kind = deviceKind(data['kind']);
        const name = text(data['to']);
        if (kind && name) summary.devices[kind] = name;
        break;
      }
      case 'device_lost': {
        const kind = deviceKind(data['kind']);
        if (kind) summary.devices[kind] = null;
        break;
      }
      default:
        break;
    }
  }

  return summary;
}
