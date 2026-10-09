import { useSyncExternalStore } from 'react';

/** O mesmo corte do `sm:` do Tailwind: abaixo dele a chamada é a do celular. */
const WIDE_SCREEN = '(min-width: 40rem)';

function query(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_SCREEN) : null;
}

function subscribe(onChange: () => void): () => void {
  const list = query();
  list?.addEventListener('change', onChange);
  return () => list?.removeEventListener('change', onChange);
}

// Sem matchMedia (jsdom, navegador muito antigo) vale a tela larga: é a chamada
// completa, e nela nada fica faltando.
function isCompact(): boolean {
  const list = query();
  return list ? !list.matches : false;
}

/**
 * Se a chamada está numa tela de celular. A decisão é em JS, e não só em
 * classes `sm:`, porque celular e navegador não são os mesmos botões em outro
 * tamanho: são controles diferentes (painel de opções contra menus suspensos).
 * Escondidos por CSS, os dois existiriam juntos no DOM — o leitor de tela
 * acharia cada botão em dobro, e os testes também.
 */
export function useCompactScreen(): boolean {
  return useSyncExternalStore(subscribe, isCompact, () => false);
}
