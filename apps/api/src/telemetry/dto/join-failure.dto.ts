import { z } from 'zod';
import { TELEMETRY_MAX_TEXT } from '@meet/shared';

const MAX_CLIENT_FIELDS = 16;
/** Dez minutos: o LiveKit desiste bem antes disso, então é folga, não limite real. */
const MAX_ELAPSED_MS = 600_000;

const value = z.union([z.string().max(TELEMETRY_MAX_TEXT), z.number().finite(), z.boolean(), z.null()]);

export const joinFailureSchema = z.object({
  reason: z.string().min(1).max(80),
  message: z.string().max(TELEMETRY_MAX_TEXT).nullable(),
  elapsedMs: z.number().int().min(0).max(MAX_ELAPSED_MS).nullable(),
  online: z.boolean().nullable(),
  client: z
    .record(z.string().max(40), value)
    .refine((c) => Object.keys(c).length <= MAX_CLIENT_FIELDS, 'campos demais'),
});

export type JoinFailureDto = z.infer<typeof joinFailureSchema>;
