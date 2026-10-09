import { TELEMETRY_MAX_TEXT, type JoinFailureReport, type TelemetryValue } from '@meet/shared';

type FailureContext = {
  /** `Date.now()` do clique em "Entrar na sala"; nulo se não se sabe. */
  startedAt: number | null;
  now: number;
  online: boolean | null;
  client: Record<string, TelemetryValue>;
};

/**
 * O relato de uma entrada que não conectou. O ConnectionError do LiveKit diz o
 * motivo em `reasonName` (servidor inalcançável, tempo esgotado…); qualquer
 * outro erro fica com o próprio nome.
 */
export function describeJoinFailure(error: unknown, context: FailureContext): JoinFailureReport {
  const failure = error as { name?: unknown; message?: unknown; reasonName?: unknown } | null;
  const reason =
    typeof failure?.reasonName === 'string' && failure.reasonName !== ''
      ? failure.reasonName
      : typeof failure?.name === 'string' && failure.name !== ''
        ? failure.name
        : 'Error';
  const message = typeof failure?.message === 'string' ? failure.message.slice(0, TELEMETRY_MAX_TEXT) : null;

  return {
    reason,
    message,
    elapsedMs: context.startedAt === null ? null : Math.max(0, context.now - context.startedAt),
    online: context.online,
    client: context.client,
  };
}
