import { seedAdmin, DEFAULT_ADMIN } from './seed';

type PrismaFake = {
  user: {
    findUnique: jest.Mock;
    create: jest.Mock;
  };
};

function fake(existing: unknown): PrismaFake {
  return {
    user: {
      findUnique: jest.fn().mockResolvedValue(existing),
      create: jest.fn().mockResolvedValue({ email: DEFAULT_ADMIN.email }),
    },
  };
}

describe('seedAdmin', () => {
  const originalNodeEnv = process.env['NODE_ENV'];
  afterEach(() => {
    process.env['NODE_ENV'] = originalNodeEnv;
  });

  it('cria a conta admin quando ela não existe', async () => {
    const prisma = fake(null);
    const r = await seedAdmin(prisma as never);

    expect(r).toEqual({ email: 'admin@mail.com', created: true });
    const data = prisma.user.create.mock.calls[0]?.[0]?.data as Record<string, unknown>;
    expect(data['email']).toBe('admin@mail.com');
    expect(data['role']).toBe('ADMIN');
    expect(data['passwordHash']).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(data)).not.toContain('senha#123');
  });

  it('é idempotente: não recria se a conta já existe', async () => {
    const prisma = fake({ id: 'u1', email: 'admin@mail.com' });
    const r = await seedAdmin(prisma as never);

    expect(r).toEqual({ email: 'admin@mail.com', created: false });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('recusa a conta padrão pública em produção', async () => {
    process.env['NODE_ENV'] = 'production';
    delete process.env['ADMIN_EMAIL'];
    delete process.env['ADMIN_PASSWORD'];
    const prisma = fake(null);
    await expect(seedAdmin(prisma as never)).rejects.toThrow(/produção/);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('cria o admin a partir de ADMIN_EMAIL/ADMIN_PASSWORD, inclusive em produção', async () => {
    // É assim que o primeiro admin nasce numa VPS: credencial de verdade, vinda
    // do ambiente, nunca a senha pública.
    process.env['NODE_ENV'] = 'production';
    process.env['ADMIN_EMAIL'] = 'chefe@empresa.com';
    process.env['ADMIN_PASSWORD'] = 'uma-senha-real-e-longa';
    const prisma = fake(null);

    const r = await seedAdmin(prisma as never);

    expect(r).toEqual({ email: 'chefe@empresa.com', created: true });
    const data = prisma.user.create.mock.calls[0]?.[0]?.data as Record<string, unknown>;
    expect(data['email']).toBe('chefe@empresa.com');
    expect(data['role']).toBe('ADMIN');
    expect(data['passwordHash']).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(data)).not.toContain('uma-senha-real-e-longa');

    delete process.env['ADMIN_EMAIL'];
    delete process.env['ADMIN_PASSWORD'];
  });
});
