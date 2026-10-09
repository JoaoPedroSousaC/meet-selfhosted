import { useEffect, useRef, type RefObject } from 'react';

/**
 * Fecha um menu aberto com Escape ou com um toque fora dele.
 *
 * O toque é `pointerdown`, e não `mousedown`: no Safari do iPhone, tocar numa
 * área que não é clicável — o vídeo, o fundo — pode não gerar mousedown
 * nenhum, e o menu ficava aberto por cima da reunião. pointerdown vem de mouse,
 * dedo e caneta do mesmo jeito.
 *
 * `inside` são as áreas que não contam como fora: o próprio menu e o botão
 * que o abre — este já alterna no clique, e fechar aqui faria o clique
 * reabrir o menu em seguida.
 */
export function useDismiss(
  open: boolean,
  close: () => void,
  inside: ReadonlyArray<RefObject<HTMLElement | null>>,
): void {
  // Guardados em ref: quem chama passa funções e listas novas a cada render, e
  // refazer os listeners por isso seria trabalho à toa.
  const latest = useRef({ close, inside });
  latest.current = { close, inside };

  useEffect(() => {
    if (!open) return;

    function onPointerDown(e: PointerEvent): void {
      const target = e.target as Node;
      if (latest.current.inside.some((ref) => ref.current?.contains(target))) return;
      latest.current.close();
    }
    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') latest.current.close();
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);
}
