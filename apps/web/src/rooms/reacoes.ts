export const TOPICO_REACOES = 'reacoes';
export const ATRIBUTO_MAO = 'maoLevantada';

/** Emojis são curtos; o limite impede usar este canal como chat paralelo. */
const TAMANHO_MAXIMO_EMOJI = 8;

export function codificarReacao(emoji: string): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({ emoji }));
}

/** Devolve null para qualquer payload que não seja uma reação válida. */
export function decodificarReacao(payload: Uint8Array): string | null {
  try {
    const cru: unknown = JSON.parse(new TextDecoder().decode(payload));
    if (typeof cru !== 'object' || cru === null) return null;
    const { emoji } = cru as { emoji?: unknown };
    if (typeof emoji !== 'string' || emoji.length === 0) return null;
    if (emoji.length > TAMANHO_MAXIMO_EMOJI) return null;
    return emoji;
  } catch {
    return null;
  }
}

/**
 * Mão levantada é estado, não evento: vive em atributo de participante, que o
 * servidor sincroniza também para quem entra depois. Uma mensagem de data
 * channel seria invisível para quem chegasse com a mão já erguida.
 */
export function maoEstaLevantada(atributos: Record<string, string> | undefined): boolean {
  return atributos?.[ATRIBUTO_MAO] === '1';
}
