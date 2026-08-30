import { describe, expect, it } from 'vitest';
import { PREFIXO_CONVIDADO, ehConvidado, identityDeConvidado } from './convidado';

describe('identityDeConvidado', () => {
  it('gera identity com o prefixo de convidado', () => {
    expect(identityDeConvidado().startsWith(PREFIXO_CONVIDADO)).toBe(true);
  });

  it('gera uma identity diferente a cada chamada', () => {
    const geradas = new Set(Array.from({ length: 100 }, () => identityDeConvidado()));
    expect(geradas.size).toBe(100);
  });
});

describe('ehConvidado', () => {
  it('reconhece a identity de convidado', () => {
    expect(ehConvidado(identityDeConvidado())).toBe(true);
  });

  it('não confunde um id de usuário com convidado', () => {
    expect(ehConvidado('9ae6699b-413b-4a36-a3a3-4a42c64fa922')).toBe(false);
  });

  it('é falso para string vazia', () => {
    expect(ehConvidado('')).toBe(false);
  });

  it('não aceita o prefixo no meio da string', () => {
    // Impede que um nome escolhido a dedo se passe por convidado ou vice-versa.
    expect(ehConvidado(`x${PREFIXO_CONVIDADO}abc`)).toBe(false);
  });
});
