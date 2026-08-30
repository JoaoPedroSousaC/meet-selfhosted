import { hashPassword, verifyPassword } from './password';

describe('hashPassword', () => {
  it('não devolve a senha em claro', async () => {
    const hash = await hashPassword('senha-secreta-123');
    expect(hash).not.toContain('senha-secreta-123');
  });

  it('produz um hash Argon2id', async () => {
    expect(await hashPassword('senha-secreta-123')).toMatch(/^\$argon2id\$/);
  });

  it('gera hashes diferentes para a mesma senha (salt aleatório)', async () => {
    const [a, b] = await Promise.all([
      hashPassword('senha-secreta-123'),
      hashPassword('senha-secreta-123'),
    ]);
    expect(a).not.toBe(b);
  });
});

describe('verifyPassword', () => {
  it('aceita a senha correta', async () => {
    const hash = await hashPassword('senha-secreta-123');
    await expect(verifyPassword(hash, 'senha-secreta-123')).resolves.toBe(true);
  });

  it('rejeita a senha errada', async () => {
    const hash = await hashPassword('senha-secreta-123');
    await expect(verifyPassword(hash, 'senha-errada')).resolves.toBe(false);
  });

  it('devolve false — em vez de lançar — para um hash malformado', async () => {
    await expect(verifyPassword('nao-e-um-hash', 'qualquer')).resolves.toBe(false);
  });
});
