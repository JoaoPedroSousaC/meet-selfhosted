/**
 * Prefixo da `identity` de um admin que entra invisível para observar.
 *
 * O admin não é visto pelos participantes (grant `hidden` do LiveKit), mas o
 * id dele fica embutido na identity — o log de auditoria precisa saber *quem*
 * observou, mesmo que a reunião não saiba.
 */
export const PREFIXO_OBSERVADOR = 'observer:';

export function identityDeObservador(userId: string): string {
  return `${PREFIXO_OBSERVADOR}${userId}`;
}

export function ehObservador(identity: string): boolean {
  return identity.startsWith(PREFIXO_OBSERVADOR);
}

/** Recupera o id do admin por trás da identity, ou null se não for observador. */
export function userIdDoObservador(identity: string): string | null {
  return ehObservador(identity) ? identity.slice(PREFIXO_OBSERVADOR.length) : null;
}
