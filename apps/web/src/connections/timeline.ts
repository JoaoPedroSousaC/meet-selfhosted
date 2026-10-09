import type { TelemetryValue } from '@meet/shared';
import type { TimelineEvent } from './api';
import { PATH_LABEL, clientLabel } from './format';

export const DEVICE: Record<string, string> = {
  microphone: 'microfone',
  camera: 'câmera',
  speaker: 'saída de som',
};

const QUALITY: Record<string, string> = {
  excellent: 'boa',
  good: 'boa',
  poor: 'instável',
  lost: 'sem conexão',
  unknown: 'desconhecida',
};

const MEDIA_ERROR: Record<string, string> = {
  NotAllowedError: 'permissão negada',
  NotFoundError: 'aparelho não encontrado',
  NotReadableError: 'em uso por outro programa',
  OverconstrainedError: 'aparelho indisponível',
  AbortError: 'interrompido pelo navegador',
};

const MEDIA_TARGET: Record<string, string> = {
  camera: 'a câmera',
  microphone: 'o microfone',
};

const DISCONNECT: Record<string, string> = {
  DUPLICATE_IDENTITY: 'entrou por outra aba ou aparelho',
  ROOM_DELETED: 'reunião encerrada',
  PARTICIPANT_REMOVED: 'removido da reunião',
  SERVER_SHUTDOWN: 'servidor reiniciado',
  SIGNAL_CLOSE: 'conexão com o servidor perdida',
  JOIN_FAILURE: 'não conseguiu entrar',
};

export const NETWORK_TYPE: Record<string, string> = {
  wifi: 'Wi-Fi',
  cellular: 'celular',
  ethernet: 'cabo',
  bluetooth: 'bluetooth',
  wimax: 'WiMAX',
  none: 'sem rede',
  other: 'outra',
  unknown: 'desconhecida',
};

const TOGGLE: Record<string, readonly [on: string, off: string]> = {
  microphone: ['microfone ligado', 'microfone desligado'],
  camera: ['câmera ligada', 'câmera desligada'],
  screen: ['apresentação iniciada', 'apresentação encerrada'],
  screen_audio: ['áudio da apresentação ligado', 'áudio da apresentação desligado'],
};

function str(value: TelemetryValue | undefined): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function duration(ms: TelemetryValue | undefined): string | null {
  if (typeof ms !== 'number') return null;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
}

function change(label: string, from: string | null, to: string | null): string {
  return from ? `${label}: ${from} → ${to ?? '—'}` : `${label}: ${to ?? '—'}`;
}

/** Um evento da telemetria como uma frase que um admin lê sem legenda. */
export function describeEvent(event: TimelineEvent): string {
  const { data } = event;

  switch (event.type) {
    case 'client_info': {
      const took = duration(data['connectMs']);
      return ['entrou', clientLabel(data), took ? `conectou em ${took}` : null]
        .filter((part): part is string => part !== null)
        .join(' · ');
    }
    case 'quality_changed': {
      const quality = str(data['quality']);
      return `qualidade: ${quality ? (QUALITY[quality] ?? quality) : '—'}`;
    }
    case 'reconnecting':
      return 'conexão caiu — reconectando…';
    case 'reconnected': {
      const took = duration(data['durationMs']);
      return took ? `reconectou em ${took}` : 'reconectou';
    }
    case 'disconnected': {
      const reason = str(data['reason']);
      if (reason === 'CLIENT_INITIATED') return 'saiu da reunião';
      return reason ? `desconectou: ${DISCONNECT[reason] ?? reason}` : 'desconectou';
    }
    case 'network_offline':
      return 'navegador ficou sem rede';
    case 'network_online':
      return 'rede do navegador voltou';
    case 'public_network_changed': {
      // Vem da API, pelo IP de quem enviou: o navegador não diz o nome da rede.
      const from = str(data['from']);
      const to = str(data['to']) ?? '—';
      return from ? `trocou de rede: ${from} → ${to}` : `rede pública: ${to}`;
    }
    case 'page_hidden':
      return 'saiu da tela — app em segundo plano ou aba escondida';
    case 'page_visible':
      return 'voltou para a tela';
    case 'device_changed': {
      const kind = str(data['kind']);
      return change(kind ? (DEVICE[kind] ?? kind) : 'aparelho', str(data['from']), str(data['to']));
    }
    case 'device_lost': {
      const kind = str(data['kind']);
      const name = str(data['name']);
      const label = kind ? (DEVICE[kind] ?? kind) : 'aparelho';
      return name ? `${label} removido: ${name}` : `${label} removido`;
    }
    case 'media_error': {
      const kind = str(data['kind']);
      const error = str(data['error']);
      const target = kind ? (MEDIA_TARGET[kind] ?? kind) : 'câmera ou microfone';
      return `erro ao abrir ${target}: ${error ? (MEDIA_ERROR[error] ?? error) : 'desconhecido'}`;
    }
    case 'track_toggled': {
      const source = str(data['source']);
      const labels = source ? TOGGLE[source] : undefined;
      if (!labels) return `${source ?? 'faixa'} ${data['on'] === true ? 'ligada' : 'desligada'}`;
      return data['on'] === true ? labels[0] : labels[1];
    }
    case 'network_changed': {
      const fromType = str(data['fromType']);
      const toType = str(data['toType']);
      const fromSpeed = str(data['fromSpeed']);
      const toSpeed = str(data['toSpeed']);
      if (!fromType && !toType) {
        return change('velocidade da rede', fromSpeed, toSpeed);
      }
      const side = (type: string | null, speed: string | null): string | null => {
        const label = type ? (NETWORK_TYPE[type] ?? type) : null;
        if (!label) return speed;
        return speed ? `${label} (${speed})` : label;
      };
      return change('rede', side(fromType, fromSpeed), side(toType, toSpeed));
    }
    case 'path_changed': {
      const from = str(data['from']);
      const to = str(data['to']);
      return change(
        'caminho da mídia',
        from ? (PATH_LABEL[from] ?? from) : null,
        to ? (PATH_LABEL[to] ?? to) : null,
      );
    }
    default:
      return event.type;
  }
}
