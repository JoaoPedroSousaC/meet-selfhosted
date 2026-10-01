import { RateLimiter } from './rate-limiter';

describe('RateLimiter', () => {
  it('deixa passar até o limite e barra o seguinte', () => {
    const limiter = new RateLimiter(3, 60_000);
    expect([1, 2, 3].map(() => limiter.allow('a', 0))).toEqual([true, true, true]);
    expect(limiter.allow('a', 1)).toBe(false);
  });

  it('libera de novo quando a janela vira', () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.allow('a', 0)).toBe(true);
    expect(limiter.allow('a', 59_999)).toBe(false);
    expect(limiter.allow('a', 60_000)).toBe(true);
  });

  it('conta cada chave em separado', () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.allow('a', 0)).toBe(true);
    expect(limiter.allow('b', 0)).toBe(true);
  });

  it('esquece as chaves de janelas vencidas', () => {
    // Convidado ganha identity nova a cada entrada: sem limpeza o mapa cresceria
    // para sempre.
    const limiter = new RateLimiter(1, 60_000);
    for (let i = 0; i < 1500; i += 1) limiter.allow(`guest:${i}`, 0);
    limiter.allow('novo', 120_000);
    expect(limiter.size).toBe(1);
  });
});
