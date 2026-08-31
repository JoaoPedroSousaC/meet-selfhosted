/**
 * Prefixo que separa convidado de usuário com conta na `identity` do token.
 * Sem ele, o painel de auditoria não distinguiria "Ana, usuária verificada"
 * de "alguém que digitou Ana".
 */
export const GUEST_PREFIX = 'guest:';

/** Uma identity nova a cada entrada: o LiveKit exige identity única por sala. */
export function createGuestIdentity(): string {
  return `${GUEST_PREFIX}${globalThis.crypto.randomUUID()}`;
}

export function isGuest(identity: string): boolean {
  return identity.startsWith(GUEST_PREFIX);
}
