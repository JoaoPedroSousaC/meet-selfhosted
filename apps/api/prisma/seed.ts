import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth/password';

export const DEFAULT_ADMIN = {
  email: 'admin@mail.com',
  name: 'Administrador',
  // Credencial de desenvolvimento, conhecida e pública. Por isso o seed
  // recusa usá-la em produção.
  password: 'senha#123',
} as const;

/**
 * Cria o primeiro admin.
 *
 * Em produção, a credencial vem de ADMIN_EMAIL/ADMIN_PASSWORD — é assim que o
 * admin nasce numa VPS. A conta padrão (senha pública) só serve em dev, e o
 * seed recusa criá-la em produção para ela nunca vazar para um servidor real.
 */
export async function seedAdmin(
  prisma: PrismaClient,
): Promise<{ email: string; created: boolean }> {
  const envEmail = process.env['ADMIN_EMAIL'];
  const envPassword = process.env['ADMIN_PASSWORD'];
  const fromEnv = envEmail !== undefined && envPassword !== undefined;

  if (!fromEnv && process.env['NODE_ENV'] === 'production') {
    throw new Error(
      'Em produção defina ADMIN_EMAIL e ADMIN_PASSWORD — a conta padrão tem senha pública.',
    );
  }

  const email = fromEnv ? (envEmail as string) : DEFAULT_ADMIN.email;
  const password = fromEnv ? (envPassword as string) : DEFAULT_ADMIN.password;
  const name = fromEnv ? email : DEFAULT_ADMIN.name;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { email, created: false };
  }

  await prisma.user.create({
    data: {
      email,
      name,
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
    },
  });

  return { email, created: true };
}

// Executado por `prisma db seed`. Ignorado quando o módulo é só importado.
if (require.main === module) {
  const prisma = new PrismaClient();
  seedAdmin(prisma)
    .then(({ email, created }) => {
      console.log(created ? `Conta ADMIN criada: ${email}` : `Conta ADMIN já existia: ${email}`);
    })
    .catch((error: Error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => void prisma.$disconnect());
}
