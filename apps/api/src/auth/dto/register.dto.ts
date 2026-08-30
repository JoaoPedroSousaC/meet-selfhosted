import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email('email inválido'),
  name: z.string().min(1, 'nome obrigatório').max(120),
  password: z.string().min(12, 'a senha precisa de ao menos 12 caracteres'),
});

export type RegisterDto = z.infer<typeof registerSchema>;
