import { describe, expect, it } from 'vitest';
import { OBSERVER_PREFIX, createObserverIdentity, getObserverUserId, isObserver } from './observer';

describe('createObserverIdentity', () => {
  it('embute o id do usuário atrás do prefixo', () => {
    expect(createObserverIdentity('u1')).toBe(`${OBSERVER_PREFIX}u1`);
  });
});

describe('isObserver', () => {
  it('reconhece a identity de observador', () => {
    expect(isObserver(createObserverIdentity('u1'))).toBe(true);
  });

  it('não confunde um usuário comum com observador', () => {
    expect(isObserver('9ae6699b-413b-4a36-a3a3')).toBe(false);
  });

  it('não confunde um convidado com observador', () => {
    expect(isObserver('guest:abc-123')).toBe(false);
  });
});

describe('getObserverUserId', () => {
  it('recupera o id do admin por trás da identity de observador', () => {
    expect(getObserverUserId(createObserverIdentity('u1'))).toBe('u1');
  });

  it('devolve null para quem não é observador', () => {
    expect(getObserverUserId('u1')).toBeNull();
  });
});
