import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TelemetryBatch } from '@meet/shared';
import { sendJoinFailure, sendTelemetry } from './api';

const batch: TelemetryBatch = {
  sentAt: '2026-10-01T15:00:00.000Z',
  roomSid: 'RM_1',
  participantSid: 'PA_1',
  events: [],
  samples: [],
};

function respond(status: number): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('sendTelemetry', () => {
  it('envia o lote autenticado pelo token de telemetria', async () => {
    const fetchMock = respond(204);

    await expect(sendTelemetry('tok', batch, true)).resolves.toBe('ok');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/telemetry');
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok');
    expect(JSON.parse(init.body as string)).toEqual(batch);
  });

  it.each([
    [401, 'stop'],
    [429, 'retry'],
    [500, 'retry'],
    [503, 'retry'],
    // Recusado pelo servidor: reenviar o mesmo lote daria o mesmo erro.
    [400, 'drop'],
    [413, 'drop'],
  ])('status %i vira %s', async (status, expected) => {
    respond(status);
    await expect(sendTelemetry('tok', batch, false)).resolves.toBe(expected);
  });

  it('desiste de um envio pendurado e trata como retry', async () => {
    // Rede "conectada mas sem saída": o fetch não falha, só não termina. Sem
    // prazo, a fila ficaria travada esperando por ele, até depois da volta.
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      ),
    );

    const pending = sendTelemetry('tok', batch, false);
    await vi.advanceTimersByTimeAsync(8000);

    await expect(pending).resolves.toBe('retry');
    vi.useRealTimers();
  });

  it('o envio de saída não leva prazo: tem que terminar mesmo com a página fechando', async () => {
    const fetchMock = respond(204);
    await sendTelemetry('tok', batch, true);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBeUndefined();
  });

  it('falha de rede vira retry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(sendTelemetry('tok', batch, false)).resolves.toBe('retry');
  });
});

describe('sendJoinFailure', () => {
  const report = {
    reason: 'ServerUnreachable',
    message: 'could not establish signal connection',
    elapsedMs: 15_000,
    online: true,
    client: { browser: 'Chrome 141' },
  };

  it('relata a tentativa que falhou, autenticada pelo token de telemetria', async () => {
    const fetchMock = respond(204);

    await sendJoinFailure('tok', report);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/telemetry/join-failure');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok');
    expect(JSON.parse(init.body as string)).toEqual(report);
  });

  it('nunca lança: quem chama está mostrando o erro de conexão', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(sendJoinFailure('tok', report)).resolves.toBeUndefined();
  });
});
