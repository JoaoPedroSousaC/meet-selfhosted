import type { JoinFailureReport, TelemetryBatch } from '@meet/shared';
import type { SendResult } from './queue';

/**
 * Prazo de um envio. Numa rede "conectada mas sem saída" o fetch não falha,
 * só não termina — e enquanto ele estiver no ar a fila não manda mais nada,
 * nem quando a conexão volta.
 */
const SEND_TIMEOUT_MS = 8000;

/**
 * Entrega um lote. Nunca lança: quem chama é a fila, que só quer saber o que
 * fazer com o lote depois.
 *
 * `keepalive` deixa a requisição terminar mesmo com a página fechando — é o
 * que salva o último lote quando a pessoa sai da reunião. Esse não leva prazo:
 * cortá-lo seria perder justamente a saída.
 */
export async function sendTelemetry(
  token: string,
  batch: TelemetryBatch,
  keepalive: boolean,
): Promise<SendResult> {
  const controller = keepalive ? null : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), SEND_TIMEOUT_MS) : null;
  try {
    const res = await fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(batch),
      keepalive,
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (res.ok) return 'ok';
    if (res.status === 401) return 'stop';
    if (res.status === 429 || res.status >= 500) return 'retry';
    return 'drop';
  } catch {
    return 'retry';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Relata uma entrada que não conectou. Uma tentativa só, sem fila: quem não
 * alcança o SFU muitas vezes ainda alcança a API, e é esse o caso que importa
 * registrar. Nunca lança — quem chama está mostrando o erro para a pessoa.
 */
export async function sendJoinFailure(token: string, report: JoinFailureReport): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    await fetch('/api/telemetry/join-failure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(report),
      signal: controller.signal,
    });
  } catch {
    // Sem rede nem para a API: não há o que fazer, e a tela já explica.
  } finally {
    clearTimeout(timer);
  }
}
