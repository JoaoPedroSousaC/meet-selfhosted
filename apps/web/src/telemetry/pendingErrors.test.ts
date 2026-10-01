import { beforeEach, describe, expect, it } from 'vitest';
import { drainMediaErrors, errorName, reportMediaError } from './pendingErrors';

beforeEach(() => {
  drainMediaErrors();
});

describe('pendingErrors', () => {
  it('guarda o erro com o tipo e o nome, e entrega uma vez só', () => {
    const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    reportMediaError('camera', denied);

    const [first] = drainMediaErrors();
    expect(first?.kind).toBe('camera');
    expect(first?.error).toBe('NotAllowedError');
    expect(Number.isNaN(Date.parse(first?.at ?? ''))).toBe(false);
    expect(drainMediaErrors()).toEqual([]);
  });

  it('não cresce sem limite se a pessoa nunca entra', () => {
    for (let i = 0; i < 50; i += 1) reportMediaError('microphone', new Error('x'));
    expect(drainMediaErrors()).toHaveLength(10);
  });

  it('dá um nome mesmo ao que não é um Error', () => {
    expect(errorName('texto solto')).toBe('Error');
    expect(errorName({ name: 'NotFoundError' })).toBe('NotFoundError');
    expect(errorName(null)).toBe('Error');
  });
});
