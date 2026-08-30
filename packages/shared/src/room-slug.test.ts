import { describe, expect, it } from 'vitest';
import { ROOM_SLUG_PATTERN, generateRoomSlug, isValidRoomSlug } from './room-slug';

describe('generateRoomSlug', () => {
  it('gera um código no formato abc-defg-hij', () => {
    expect(generateRoomSlug()).toMatch(ROOM_SLUG_PATTERN);
  });

  it('gera códigos distintos em chamadas sucessivas', () => {
    const slugs = new Set(Array.from({ length: 200 }, () => generateRoomSlug()));
    expect(slugs.size).toBe(200);
  });
});

describe('isValidRoomSlug', () => {
  it('aceita um código bem formado', () => {
    expect(isValidRoomSlug('abc-defg-hij')).toBe(true);
  });

  it('aceita todo código que ele mesmo gera', () => {
    for (let i = 0; i < 100; i += 1) {
      expect(isValidRoomSlug(generateRoomSlug())).toBe(true);
    }
  });

  it.each([
    ['maiúsculas', 'ABC-defg-hij'],
    ['dígitos', 'a1c-defg-hij'],
    ['grupo curto demais', 'ab-defg-hij'],
    ['grupo longo demais', 'abcd-defg-hij'],
    ['sem hífens', 'abcdefghij'],
    ['hífen sobrando no fim', 'abc-defg-hij-'],
    ['espaço em volta', ' abc-defg-hij '],
    ['string vazia', ''],
  ])('rejeita %s', (_caso, entrada) => {
    expect(isValidRoomSlug(entrada)).toBe(false);
  });
});
