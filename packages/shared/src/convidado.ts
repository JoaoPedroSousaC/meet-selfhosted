/**
 * Prefixo que separa convidado de usuário com conta na `identity` do token.
 *
 * O nome de um convidado é auto-declarado: não passou por autenticação. O
 * prefixo é o que permite ao painel de auditoria distinguir "Ana, usuária
 * verificada" de "alguém que digitou Ana" — sem ele o histórico mentiria por
 * omissão.
 */
export const PREFIXO_CONVIDADO = 'guest:';

/** Uma identity nova a cada entrada: o LiveKit exige identity única por sala. */
export function identityDeConvidado(): string {
  return `${PREFIXO_CONVIDADO}${globalThis.crypto.randomUUID()}`;
}

export function ehConvidado(identity: string): boolean {
  return identity.startsWith(PREFIXO_CONVIDADO);
}
