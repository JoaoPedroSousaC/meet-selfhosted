import { z } from 'zod';

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, 'nome obrigatório').max(120),
});

export type CreateRoomDto = z.infer<typeof createRoomSchema>;
