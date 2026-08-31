/**
 * Chave de fixação: identidade mais fonte. Só a identidade não basta — a mesma
 * pessoa pode publicar câmera e tela ao mesmo tempo, e fixar uma não é fixar a
 * outra.
 */
export function pinKey(identity: string, source: string): string {
  return `${identity}|${source}`;
}

/** Atalho para quem só fala em pessoas, como a lista de participantes. */
export function cameraPinKey(identity: string): string {
  return pinKey(identity, 'camera');
}
