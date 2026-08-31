import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth/password';

export const ADMIN_PADRAO = {
  email: 'admin@mail.com',
  name: 'Administrador',
  // Credencial de desenvolvimento, conhecida e publica. Por isso o seed
  // recusa usa-la em producao.
  password: 'senha#123',
} as const;

/**
 * Cria o primeiro admin.
 *
 * Em produção, a credencial vem de ADMIN_EMAIL/ADMIN_PASSWORD — é assim que o
 * admin nasce numa VPS. A conta padrão (senha pública) só serve em dev, e o
 * seed recusa cria-la em produção para ela nunca vazar para um servidor real.
 */
export async function semearAdmin(
  prisma: PrismaClient,
): Promise<{ email: string; criado: boolean }> {
  const emailEnv = process.env['ADMIN_EMAIL'];
  const senhaEnv = process.env['ADMIN_PASSWORD'];
  const daEnv = emailEnv !== undefined && senhaEnv !== undefined;

  if (!daEnv && process.env['NODE_ENV'] === 'production') {
    throw new Error(
      'Em produção defina ADMIN_EMAIL e ADMIN_PASSWORD — a conta padrão tem senha pública.',
    );
  }

  const email = daEnv ? (emailEnv as string) : ADMIN_PADRAO.email;
  const password = daEnv ? (senhaEnv as string) : ADMIN_PADRAO.password;
  const name = daEnv ? email : ADMIN_PADRAO.name;

  const existente = await prisma.user.findUnique({ where: { email } });
  if (existente) {
    return { email, criado: false };
  }

  await prisma.user.create({
    data: {
      email,
      name,
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
    },
  });

  return { email, criado: true };
}

// Executado por `prisma db seed`. Ignorado quando o modulo e so importado.
if (require.main === module) {
  const prisma = new PrismaClient();
  semearAdmin(prisma)
    .then(({ email, criado }) => {
      console.log(criado ? `Conta ADMIN criada: ${email}` : `Conta ADMIN já existia: ${email}`);
    })
    .catch((erro: Error) => {
      console.error(erro.message);
      process.exitCode = 1;
    })
    .finally(() => void prisma.$disconnect());
}
