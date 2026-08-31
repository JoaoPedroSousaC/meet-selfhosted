/**
 * Prefixo da `identity` de um admin que entra invisível para observar.
 * O id dele fica embutido na identity porque o log de auditoria precisa saber
 * quem observou, mesmo que a reunião não saiba.
 */
export const OBSERVER_PREFIX = 'observer:';

export function createObserverIdentity(userId: string): string {
  return `${OBSERVER_PREFIX}${userId}`;
}

export function isObserver(identity: string): boolean {
  return identity.startsWith(OBSERVER_PREFIX);
}

export function getObserverUserId(identity: string): string | null {
  return isObserver(identity) ? identity.slice(OBSERVER_PREFIX.length) : null;
}
