import { describe, expect, it } from 'vitest';
import { describeJoinFailure } from './joinFailure';

const context = {
  startedAt: Date.parse('2026-10-09T14:00:00.000Z'),
  now: Date.parse('2026-10-09T14:00:15.500Z'),
  online: true,
  client: { browser: 'Chrome 141', os: 'Windows', mobile: false },
};

describe('describeJoinFailure', () => {
  it('usa o motivo do LiveKit e quanto tempo levou para falhar', () => {
    // É a forma de um ConnectionError do livekit-client.
    const error = Object.assign(new Error('could not establish pc connection'), {
      name: 'ConnectionError',
      reasonName: 'ServerUnreachable',
    });

    expect(describeJoinFailure(error, context)).toEqual({
      reason: 'ServerUnreachable',
      message: 'could not establish pc connection',
      elapsedMs: 15_500,
      online: true,
      client: { browser: 'Chrome 141', os: 'Windows', mobile: false },
    });
  });

  it('erro que não é do LiveKit fica com o nome do erro', () => {
    expect(describeJoinFailure(new TypeError('falhou'), context).reason).toBe('TypeError');
  });

  it('corta a mensagem em 200 caracteres', () => {
    const report = describeJoinFailure(new Error('x'.repeat(500)), context);
    expect(report.message).toHaveLength(200);
  });

  it('sem saber quando começou, não inventa o tempo', () => {
    expect(describeJoinFailure(new Error('x'), { ...context, startedAt: null }).elapsedMs).toBeNull();
  });
});
