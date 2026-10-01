import type { TelemetryBatch } from '@meet/shared';
import type { SendResult } from './queue';

/**
 * Entrega um lote. Nunca lança: quem chama é a fila, que só quer saber o que
 * fazer com o lote depois.
 *
 * `keepalive` deixa a requisição terminar mesmo com a página fechando — é o
 * que salva o último lote quando a pessoa sai da reunião.
 */
export async function sendTelemetry(
  token: string,
  batch: TelemetryBatch,
  keepalive: boolean,
): Promise<SendResult> {
  try {
    const res = await fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(batch),
      keepalive,
    });
    if (res.ok) return 'ok';
    if (res.status === 401) return 'stop';
    if (res.status === 429 || res.status >= 500) return 'retry';
    return 'drop';
  } catch {
    return 'retry';
  }
}
