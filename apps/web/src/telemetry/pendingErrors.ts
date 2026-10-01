export type PendingMediaError = {
  at: string;
  kind: 'microphone' | 'camera';
  error: string;
};

const MAX_PENDING = 10;
const pending: PendingMediaError[] = [];

export function errorName(error: unknown): string {
  const name = (error as { name?: unknown } | null)?.name;
  return typeof name === 'string' && name !== '' ? name : 'Error';
}

/**
 * Erro ao abrir câmera ou microfone na pré-sala — antes de existir sala, token
 * ou fila. Fica guardado aqui e segue com a telemetria se a pessoa entrar. Se
 * ela desistir, nada é enviado.
 */
export function reportMediaError(kind: 'microphone' | 'camera', error: unknown): void {
  if (pending.length >= MAX_PENDING) return;
  pending.push({ at: new Date().toISOString(), kind, error: errorName(error) });
}

export function drainMediaErrors(): PendingMediaError[] {
  return pending.splice(0);
}
