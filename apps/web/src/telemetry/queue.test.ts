import { describe, expect, it, vi } from 'vitest';
import { emptySample, type TelemetryEvent, type TelemetrySample } from '@meet/shared';
import { MAX_QUEUED, TelemetryQueue, type Outgoing, type SendResult } from './queue';

const AT = '2026-10-01T15:00:00.000Z';

function event(n: number): TelemetryEvent {
  return { id: `e${n}`, type: 'reconnecting', at: AT, data: {} };
}

function sample(n: number): TelemetrySample {
  return emptySample(`s${n}`, AT);
}

/** Um remetente que responde o que o teste mandar e guarda o que recebeu. */
function sender(...results: SendResult[]) {
  const sent: Outgoing[] = [];
  const send = vi.fn(async (items: Outgoing): Promise<SendResult> => {
    sent.push(items);
    return results[sent.length - 1] ?? 'ok';
  });
  return { send, sent };
}

describe('TelemetryQueue', () => {
  it('envia o que tem e esvazia', async () => {
    const { send, sent } = sender();
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));
    queue.pushSample(sample(1));

    await queue.tick();

    expect(sent).toHaveLength(1);
    expect(sent[0]?.events.map((e) => e.id)).toEqual(['e1']);
    expect(sent[0]?.samples.map((s) => s.id)).toEqual(['s1']);
    expect(queue.size).toBe(0);
  });

  it('não envia lote vazio', async () => {
    const { send } = sender();
    await new TelemetryQueue(send).tick();
    expect(send).not.toHaveBeenCalled();
  });

  it('guarda o lote quando o envio falha e reenvia depois', async () => {
    const { send, sent } = sender('retry', 'ok');
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));

    await queue.tick();
    expect(queue.size).toBe(1);

    await queue.flush();
    expect(sent[1]?.events.map((e) => e.id)).toEqual(['e1']);
    expect(queue.size).toBe(0);
  });

  it('trata exceção do envio como falha, sem perder nada', async () => {
    const send = vi.fn().mockRejectedValue(new Error('rede'));
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));

    await expect(queue.tick()).resolves.toBeUndefined();
    expect(queue.size).toBe(1);
  });

  it('espera cada vez mais entre as tentativas, até um teto', async () => {
    // Com a API fora do ar, martelar a cada 10 s só gasta bateria e rede.
    const send = vi.fn(async (): Promise<SendResult> => 'retry');
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));

    // Em quais dos 20 primeiros ticks houve tentativa: pulos de 1, 2, 4 e
    // depois 6 (o teto).
    const attempts: number[] = [];
    for (let tick = 1; tick <= 20; tick += 1) {
      const before = send.mock.calls.length;
      await queue.tick();
      if (send.mock.calls.length > before) attempts.push(tick);
    }
    expect(attempts).toEqual([1, 3, 6, 11, 18]);
  });

  it('esperar a sala conectar não conta como falha', async () => {
    // Enquanto a sala conecta não há para onde mandar. Tratar isso como falha
    // acumulava espera, e a pessoa ficava sem dados no painel depois de entrar.
    const { send } = sender('wait', 'ok');
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));

    await queue.tick();
    expect(queue.size).toBe(1);

    await queue.tick();
    expect(send).toHaveBeenCalledTimes(2);
    expect(queue.size).toBe(0);
  });

  it('flush ignora a espera: é o que se chama quando a rede volta', async () => {
    const { send } = sender('retry', 'ok');
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));
    await queue.tick();

    await queue.flush();

    expect(send).toHaveBeenCalledTimes(2);
    expect(queue.size).toBe(0);
  });

  it('descarta o lote recusado em vez de reenviar para sempre', async () => {
    // Um 400 não melhora na segunda tentativa: insistir travaria a fila.
    const { send } = sender('drop');
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));

    await queue.tick();
    expect(queue.size).toBe(0);

    await queue.tick();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('para de vez quando o token não vale mais', async () => {
    const { send } = sender('stop');
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));
    await queue.tick();

    queue.pushEvent(event(2));
    queue.pushSample(sample(2));
    await queue.flush();

    expect(queue.size).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('drena a fila em vários lotes, em ordem, respeitando o tamanho de cada um', async () => {
    // A volta de uma queda longa: muito mais itens do que cabe num lote.
    const { send, sent } = sender();
    const queue = new TelemetryQueue(send);
    for (let i = 0; i < 120; i += 1) queue.pushEvent(event(i));
    for (let i = 0; i < 70; i += 1) queue.pushSample(sample(i));

    await queue.flush();

    expect(sent.map((b) => [b.events.length, b.samples.length])).toEqual([
      [50, 30],
      [50, 30],
      [20, 10],
    ]);
    expect(sent[0]?.events[0]?.id).toBe('e0');
    expect(sent[2]?.events.at(-1)?.id).toBe('e119');
    expect(queue.size).toBe(0);
  });

  it('para de drenar na primeira falha', async () => {
    const { send } = sender('ok', 'retry');
    const queue = new TelemetryQueue(send);
    for (let i = 0; i < 120; i += 1) queue.pushEvent(event(i));

    await queue.flush();

    expect(send).toHaveBeenCalledTimes(2);
    expect(queue.size).toBe(70);
  });

  it('passando do teto, perde os mais antigos', async () => {
    const { send, sent } = sender();
    const queue = new TelemetryQueue(send);
    for (let i = 0; i < MAX_QUEUED + 10; i += 1) queue.pushEvent(event(i));

    expect(queue.size).toBe(MAX_QUEUED);
    await queue.flush();
    expect(sent[0]?.events[0]?.id).toBe('e10');
  });

  it('não envia o mesmo lote duas vezes em paralelo', async () => {
    let release: (result: SendResult) => void = () => undefined;
    const send = vi.fn(
      () =>
        new Promise<SendResult>((resolve) => {
          release = resolve;
        }),
    );
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));

    const first = queue.flush();
    await queue.flush();
    expect(send).toHaveBeenCalledTimes(1);

    release('ok');
    await first;
  });

  it('o que chega durante um envio fica para o próximo', async () => {
    let release: (result: SendResult) => void = () => undefined;
    const send = vi.fn(
      () =>
        new Promise<SendResult>((resolve) => {
          release = resolve;
        }),
    );
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));

    const flushing = queue.flush();
    queue.pushEvent(event(2));
    release('ok');
    // O segundo envio (do item que chegou no meio) fica pendurado: resolver.
    await Promise.resolve();
    await Promise.resolve();
    release('retry');
    await flushing;

    expect(queue.size).toBe(1);
  });

  it('repassa o keepalive ao remetente', async () => {
    const { send } = sender();
    const queue = new TelemetryQueue(send);
    queue.pushEvent(event(1));

    await queue.flush({ keepalive: true });

    expect(send).toHaveBeenCalledWith(expect.anything(), { keepalive: true });
  });
});
