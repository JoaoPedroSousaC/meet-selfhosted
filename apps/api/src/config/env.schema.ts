import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  LIVEKIT_URL: z.string().url(),
  // URL pública do SFU, entregue ao navegador. A API fala com o LiveKit pela
  // rede interna (LIVEKIT_URL), mas o navegador precisa do endereço externo —
  // em dev os dois coincidem, em produção não. Ausente = usa LIVEKIT_URL.
  LIVEKIT_PUBLIC_URL: z.string().url().optional(),
  LIVEKIT_API_KEY: z.string().min(1),
  LIVEKIT_API_SECRET: z
    .string()
    .min(32, 'LIVEKIT_API_SECRET precisa ter ao menos 32 caracteres'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter ao menos 32 caracteres'),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(12),
  PORT: z.coerce.number().int().positive().default(3000),
});

export type Env = z.infer<typeof envSchema>;

/** Valida o ambiente na subida. Lança com a lista de campos inválidos. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const detalhes = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Ambiente inválido — ${detalhes}`);
  }
  return result.data;
}
