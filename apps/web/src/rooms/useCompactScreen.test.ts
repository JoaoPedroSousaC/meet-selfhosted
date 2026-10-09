import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCompactScreen } from './useCompactScreen';

type Listener = () => void;

/** Uma tela de largura ajustável: `matches` responde à consulta de tela larga. */
function stubScreen(wide: boolean): { resize: (wide: boolean) => void } {
  const listeners = new Set<Listener>();
  let current = wide;
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query,
    get matches() {
      return current;
    },
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
  }));
  return {
    resize(next: boolean) {
      current = next;
      for (const l of listeners) l();
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useCompactScreen', () => {
  it('sem matchMedia fica com a chamada completa', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result } = renderHook(() => useCompactScreen());
    expect(result.current).toBe(false);
  });

  it('abaixo do sm é tela de celular', () => {
    stubScreen(false);
    const { result } = renderHook(() => useCompactScreen());
    expect(result.current).toBe(true);
  });

  it('do sm para cima é tela de navegador', () => {
    stubScreen(true);
    const { result } = renderHook(() => useCompactScreen());
    expect(result.current).toBe(false);
  });

  it('acompanha a tela quando ela muda de largura', () => {
    const screen = stubScreen(true);
    const { result } = renderHook(() => useCompactScreen());

    act(() => screen.resize(false));

    expect(result.current).toBe(true);
  });
});
