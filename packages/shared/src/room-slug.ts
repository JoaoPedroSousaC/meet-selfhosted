export const ROOM_SLUG_PATTERN = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
const GROUP_SIZES = [3, 4, 3] as const;

// Maior múltiplo de 26 abaixo de 256. Bytes acima disso são descartados:
// sem isso as 22 primeiras letras sairiam ~9% mais vezes que as demais.
const LIMITE_SEM_VIES = 256 - (256 % ALPHABET.length);

// globalThis.crypto — e não node:crypto — para o pacote continuar
// importável tanto pela API quanto pelo bundle do navegador.
function randomGroup(size: number): string {
  let group = '';
  while (group.length < size) {
    const bytes = new Uint8Array(size - group.length);
    globalThis.crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < LIMITE_SEM_VIES) {
        group += ALPHABET.charAt(byte % ALPHABET.length);
      }
    }
  }
  return group;
}

/** Gera um código de sala no formato `abc-defg-hij`. */
export function generateRoomSlug(): string {
  return GROUP_SIZES.map(randomGroup).join('-');
}

/** Valida o formato de um código de sala. */
export function isValidRoomSlug(value: string): boolean {
  return ROOM_SLUG_PATTERN.test(value);
}
