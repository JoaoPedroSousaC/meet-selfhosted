import {
  TELEMETRY_MAX_EVENTS_PER_BATCH,
  TELEMETRY_MAX_SAMPLES_PER_BATCH,
  type TelemetryEvent,
  type TelemetrySample,
} from '@meet/shared';

/**
 * - `ok`: gravado.
 * - `drop`: o servidor recusou este lote; reenviar não muda nada.
 * - `retry`: não chegou (rede, servidor fora, limite de lotes).
 * - `wait`: ainda não há para onde mandar (a sala está conectando). Não é
 *   falha: o próximo tick tenta de novo, sem espera acumulada.
 * - `stop`: o token não vale mais; não há por que continuar coletando.
 */
export type SendResult = 'ok' | 'drop' | 'retry' | 'wait' | 'stop';

export type Outgoing = { events: TelemetryEvent[]; samples: TelemetrySample[] };

export type Sender = (items: Outgoing, options: { keepalive: boolean }) => Promise<SendResult>;

/** Teto de cada lista. 500 amostras são mais de 80 minutos sem conseguir enviar. */
export const MAX_QUEUED = 500;

/** Depois de falhas seguidas, quantos ticks no máximo ficam sem tentar. */
const MAX_SKIPPED_TICKS = 6;

/** Lotes por flush: sobra para esvaziar as duas listas cheias de uma vez. */
const MAX_ROUNDS = 20;

/**
 * Guarda o que foi coletado até conseguir entregar. Em memória: se a aba
 * fechar durante uma queda, o que estava aqui se perde — e tudo bem, a queda
 * em si o painel já vê pela falta de reporte.
 */
export class TelemetryQueue {
  private events: TelemetryEvent[] = [];
  private samples: TelemetrySample[] = [];
  private sending = false;
  private stopped = false;
  private failures = 0;
  private skip = 0;

  constructor(private readonly send: Sender) {}

  get size(): number {
    return this.events.length + this.samples.length;
  }

  pushEvent(event: TelemetryEvent): void {
    if (this.stopped) return;
    this.events.push(event);
    if (this.events.length > MAX_QUEUED) this.events.splice(0, this.events.length - MAX_QUEUED);
  }

  pushSample(sample: TelemetrySample): void {
    if (this.stopped) return;
    this.samples.push(sample);
    if (this.samples.length > MAX_QUEUED) this.samples.splice(0, this.samples.length - MAX_QUEUED);
  }

  /** O envio periódico. Depois de uma falha, pula alguns ticks antes de tentar de novo. */
  async tick(): Promise<void> {
    if (this.skip > 0) {
      this.skip -= 1;
      return;
    }
    await this.flush();
  }

  /** Envia agora, sem olhar a espera — para quando a rede volta e para a saída da página. */
  async flush(options: { keepalive: boolean } = { keepalive: false }): Promise<void> {
    if (this.sending || this.stopped) return;
    this.sending = true;
    try {
      for (let round = 0; round < MAX_ROUNDS && this.size > 0; round += 1) {
        const events = this.events.slice(0, TELEMETRY_MAX_EVENTS_PER_BATCH);
        const samples = this.samples.slice(0, TELEMETRY_MAX_SAMPLES_PER_BATCH);

        let result: SendResult;
        try {
          result = await this.send({ events, samples }, options);
        } catch {
          result = 'retry';
        }

        if (result === 'wait') return;
        if (result === 'retry') {
          this.failures += 1;
          this.skip = Math.min(2 ** (this.failures - 1), MAX_SKIPPED_TICKS);
          return;
        }
        this.failures = 0;
        this.skip = 0;

        if (result === 'stop') {
          this.stopped = true;
          this.events = [];
          this.samples = [];
          return;
        }

        // Remove pelo id, e não pelas primeiras N posições: enquanto o envio
        // estava no ar pode ter chegado item novo, ou o teto ter cortado o início.
        const sentEvents = new Set(events.map((e) => e.id));
        const sentSamples = new Set(samples.map((s) => s.id));
        this.events = this.events.filter((e) => !sentEvents.has(e.id));
        this.samples = this.samples.filter((s) => !sentSamples.has(s.id));
      }
    } finally {
      this.sending = false;
    }
  }
}
