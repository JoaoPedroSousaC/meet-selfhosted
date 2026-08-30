import { describe, expect, it } from 'vitest';
import { ATRIBUTO_MAO, codificarReacao, decodificarReacao, maoEstaLevantada } from './reacoes';

describe('codificação de reações', () => {
  it('faz round-trip de um emoji', () => {
    expect(decodificarReacao(codificarReacao('👏'))).toBe('👏');
  });

  it('devolve null para payload que não é JSON', () => {
    expect(decodificarReacao(new TextEncoder().encode('não é json'))).toBeNull();
  });

  it('devolve null para JSON sem o campo emoji', () => {
    expect(decodificarReacao(new TextEncoder().encode('{"outra":"coisa"}'))).toBeNull();
  });

  it('devolve null para emoji longo demais', () => {
    // Guarda contra alguém usar o canal de reações para mandar texto.
    expect(decodificarReacao(codificarReacao('x'.repeat(50)))).toBeNull();
  });
});

describe('maoEstaLevantada', () => {
  it('é falso quando não há atributos', () => {
    expect(maoEstaLevantada(undefined)).toBe(false);
  });

  it('é falso quando o atributo está ausente', () => {
    expect(maoEstaLevantada({ outro: 'valor' })).toBe(false);
  });

  it('é verdadeiro quando o atributo vale "1"', () => {
    expect(maoEstaLevantada({ [ATRIBUTO_MAO]: '1' })).toBe(true);
  });

  it('é falso quando o atributo foi zerado', () => {
    // Baixar a mão grava string vazia: atributos não podem ser removidos.
    expect(maoEstaLevantada({ [ATRIBUTO_MAO]: '' })).toBe(false);
  });
});
