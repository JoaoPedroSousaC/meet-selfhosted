import { z } from 'zod';

export const guestTokenSchema = z.object({
  name: z.string().trim().min(1, 'nome obrigatório').max(60),
});

export type GuestTokenDto = z.infer<typeof guestTokenSchema>;
