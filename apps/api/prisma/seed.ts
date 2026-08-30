import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth/password';

export const ADMIN_PADRAO = {
  email: 'admin@mail.com',
  name: 'Administrador',
  // Credencial de desenvolvimento, conhecida e publica. Por isso o seed
  // recusa rodar em producao.
  password: 'senha#123',
} as const;

export async function semearAdmin(
  prisma: PrismaClient,
): Promise<{ email: string; criado: boolean }> {
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error(
      'O seed cria uma conta com senha pública e conhecida — recusado em produção.',
    );
  }

  const existente = await prisma.user.findUnique({ where: { email: ADMIN_PADRAO.email } });
  if (existente) {
    return { email: ADMIN_PADRAO.email, criado: false };
  }

  await prisma.user.create({
    data: {
      email: ADMIN_PADRAO.email,
      name: ADMIN_PADRAO.name,
      passwordHash: await hashPassword(ADMIN_PADRAO.password),
      role: 'ADMIN',
    },
  });

  return { email: ADMIN_PADRAO.email, criado: true };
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
