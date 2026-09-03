import '@testing-library/jest-dom/vitest';

// jsdom não implementa scrollIntoView. Preencher aqui em vez de pôr guarda
// defensiva no componente: a lacuna é do ambiente de teste, não do código.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = (): void => undefined;
}

// jsdom também não implementa ResizeObserver. O observador registra e nunca
// dispara: nada muda de tamanho aqui, e a grade cai no padrão de colunas —
// que é testado direto em tiling.test.ts, sem DOM.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}
