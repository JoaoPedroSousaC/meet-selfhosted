import { describe, expect, it } from 'vitest';
import { GUEST_PREFIX, createGuestIdentity, isGuest } from './guest';

describe('createGuestIdentity', () => {
  it('gera identity com o prefixo de convidado', () => {
    expect(createGuestIdentity().startsWith(GUEST_PREFIX)).toBe(true);
  });

  it('gera uma identity diferente a cada chamada', () => {
    const identities = new Set(Array.from({ length: 100 }, () => createGuestIdentity()));
    expect(identities.size).toBe(100);
  });
});

describe('isGuest', () => {
  it('reconhece a identity de convidado', () => {
    expect(isGuest(createGuestIdentity())).toBe(true);
  });

  it('não confunde um id de usuário com convidado', () => {
    expect(isGuest('9ae6699b-413b-4a36-a3a3-4a42c64fa922')).toBe(false);
  });

  it('é falso para string vazia', () => {
    expect(isGuest('')).toBe(false);
  });

  it('não aceita o prefixo no meio da string', () => {
    expect(isGuest(`x${GUEST_PREFIX}abc`)).toBe(false);
  });
});
