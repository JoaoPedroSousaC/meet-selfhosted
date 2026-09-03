import { useCallback, useEffect, useRef, useState } from 'react';

type Size = { width: number; height: number };

/**
 * Mede um elemento e reage quando ele muda de tamanho. A grade precisa disso
 * para decidir as colunas: o formato da área — e não só a quantidade de gente —
 * é o que diz se dois tiles cabem lado a lado ou empilhados.
 *
 * O ref é uma callback em vez de um objeto porque o elemento observado nasce e
 * morre com o layout: em `useEffect` o observador chegaria um render atrasado.
 *
 * Enquanto ninguém mediu nada — o primeiro render — a medida fica zerada, e
 * quem consome cai no padrão.
 */
export function useElementSize<T extends Element>(): [(node: T | null) => void, Size] {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const observer = useRef<ResizeObserver | null>(null);

  const ref = useCallback((node: T | null) => {
    observer.current?.disconnect();
    observer.current = null;

    if (!node) return;

    const active = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) setSize({ width: box.width, height: box.height });
    });
    active.observe(node);
    observer.current = active;
  }, []);

  useEffect(() => () => observer.current?.disconnect(), []);

  return [ref, size];
}
