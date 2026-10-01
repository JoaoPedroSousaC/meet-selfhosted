import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TelemetryBatch } from '@meet/shared';
import { sendTelemetry } from './api';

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

  it('falha de rede vira retry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(sendTelemetry('tok', batch, false)).resolves.toBe('retry');
  });
});
