import { describe, expect, it } from 'vitest';
import { tileColumns } from './tiling';

// Medidas reais de área de vídeo: celular em pé, celular deitado, notebook e
// monitor largo com painel lateral aberto.
const PHONE = { width: 360, height: 560 };
const PHONE_LANDSCAPE = { width: 640, height: 320 };
const LAPTOP = { width: 1280, height: 720 };
const WIDE = { width: 1900, height: 790 };

describe('tileColumns', () => {
  it('dá a área inteira a quem está sozinho', () => {
    expect(tileColumns(1, LAPTOP.width, LAPTOP.height)).toBe(1);
  });

  it('empilha duas pessoas no celular em pé', () => {
    expect(tileColumns(2, PHONE.width, PHONE.height)).toBe(1);
  });

  it('põe duas pessoas lado a lado no notebook', () => {
    expect(tileColumns(2, LAPTOP.width, LAPTOP.height)).toBe(2);
  });

  it('divide quatro pessoas em 2x2 no celular em pé', () => {
    expect(tileColumns(4, PHONE.width, PHONE.height)).toBe(2);
  });

  it('mantém 2x2 para quatro pessoas no notebook', () => {
    expect(tileColumns(4, LAPTOP.width, LAPTOP.height)).toBe(2);
  });

  it('põe três pessoas numa linha só quando a tela é bem larga', () => {
    expect(tileColumns(3, WIDE.width, WIDE.height)).toBe(3);
  });

  it('deixa a terceira pessoa na linha de baixo quando a tela é 16:9', () => {
    expect(tileColumns(3, LAPTOP.width, LAPTOP.height)).toBe(2);
  });

  it('usa três colunas para seis pessoas no notebook', () => {
    expect(tileColumns(6, LAPTOP.width, LAPTOP.height)).toBe(3);
  });

  it('nunca pede mais colunas do que há pessoas', () => {
    expect(tileColumns(2, 2560, 700)).toBe(2);
  });

  it('aproveita a largura do celular deitado', () => {
    expect(tileColumns(2, PHONE_LANDSCAPE.width, PHONE_LANDSCAPE.height)).toBe(2);
  });

  it('cai na raiz quadrada enquanto a área não foi medida', () => {
    expect(tileColumns(5, 0, 0)).toBe(3);
  });

  it('trata a grade vazia como uma coluna, sem divisão por zero', () => {
    expect(tileColumns(0, LAPTOP.width, LAPTOP.height)).toBe(1);
  });
});
