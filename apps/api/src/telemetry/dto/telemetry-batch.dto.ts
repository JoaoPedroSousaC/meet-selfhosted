import { z } from 'zod';
import {
  TELEMETRY_EVENT_TYPES,
  TELEMETRY_LIMITATIONS,
  TELEMETRY_MAX_EVENTS_PER_BATCH,
  TELEMETRY_MAX_SAMPLES_PER_BATCH,
  TELEMETRY_MAX_TEXT,
  TELEMETRY_QUALITIES,
} from '@meet/shared';

const MAX_DATA_FIELDS = 16;
/** Teto das colunas Int do Postgres, com folga. */
const MAX_INT = 2_000_000_000;

const instant = z.string().datetime();
const value = z.union([z.string().max(TELEMETRY_MAX_TEXT), z.number().finite(), z.boolean(), z.null()]);
const count = z.number().int().min(0).max(MAX_INT).nullable();
const percent = z.number().min(0).max(100).nullable();

// Nenhum campo é opcional nem tem default: o navegador sempre manda o formato
// inteiro (ver emptySample em @meet/shared), e assim a entrada e a saída do
// schema têm o mesmo tipo — que é o que o ZodValidationPipe espera.
const eventSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(TELEMETRY_EVENT_TYPES),
  at: instant,
  data: z
    .record(z.string().max(40), value)
    .refine((d) => Object.keys(d).length <= MAX_DATA_FIELDS, 'campos demais'),
});

const sampleSchema = z.object({
  id: z.string().uuid(),
  at: instant,
  quality: z.enum(TELEMETRY_QUALITIES).nullable(),
  rttMs: count,
  availableOutKbps: count,
  sendKbps: count,
  recvKbps: count,
  upLossPct: percent,
  downLossPct: percent,
  jitterMs: count,
  micLevel: z.number().min(0).max(1).nullable(),
  audioConcealedPct: percent,
  camWidth: count,
  camHeight: count,
  camFps: count,
  limitation: z.enum(TELEMETRY_LIMITATIONS).nullable(),
  screenWidth: count,
  screenHeight: count,
  screenFps: count,
  freezeCount: count,
  freezeMs: count,
});

export const telemetryBatchSchema = z.object({
  sentAt: instant,
  roomSid: z.string().min(1).max(64),
  participantSid: z.string().min(1).max(64),
  events: z.array(eventSchema).max(TELEMETRY_MAX_EVENTS_PER_BATCH),
  samples: z.array(sampleSchema).max(TELEMETRY_MAX_SAMPLES_PER_BATCH),
});

export type TelemetryBatchDto = z.infer<typeof telemetryBatchSchema>;
