import { describe, expect, it } from 'vitest';
import { PREFIXO_OBSERVADOR, ehObservador, identityDeObservador, userIdDoObservador } from './observador';

describe('identityDeObservador', () => {
  it('embute o id do usuário atrás do prefixo', () => {
    expect(identityDeObservador('u1')).toBe(`${PREFIXO_OBSERVADOR}u1`);
  });
});

describe('ehObservador', () => {
  it('reconhece a identity de observador', () => {
    expect(ehObservador(identityDeObservador('u1'))).toBe(true);
  });

  it('não confunde um usuário comum com observador', () => {
    expect(ehObservador('9ae6699b-413b-4a36-a3a3')).toBe(false);
  });

  it('não confunde um convidado com observador', () => {
    expect(ehObservador('guest:abc-123')).toBe(false);
  });
});

describe('userIdDoObservador', () => {
  it('recupera o id do admin por trás da identity de observador', () => {
    // O log precisa saber QUEM observou — a identity carrega o id de volta.
    expect(userIdDoObservador(identityDeObservador('u1'))).toBe('u1');
  });

  it('devolve null para quem não é observador', () => {
    expect(userIdDoObservador('u1')).toBeNull();
  });
});
