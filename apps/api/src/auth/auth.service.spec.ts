import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { hashPassword } from './password';
import type { UsersService } from '../users/users.service';

describe('AuthService.login', () => {
  const jwt = { signAsync: jest.fn().mockResolvedValue('jwt-assinado') };

  function build(usuarioEncontrado: unknown): AuthService {
    const users = {
      findByEmail: jest.fn().mockResolvedValue(usuarioEncontrado),
    } as unknown as UsersService;
    return new AuthService(users, jwt as never, { getOrThrow: () => 12 } as never);
  }

  it('devolve usuário e token quando a senha confere', async () => {
    const service = build({
      id: 'u1',
      email: 'joao@empresa.com',
      name: 'João',
      role: 'USER',
      passwordHash: await hashPassword('senha-secreta-123'),
    });

    const { user, token } = await service.login('joao@empresa.com', 'senha-secreta-123');
    expect(user).toEqual({ id: 'u1', email: 'joao@empresa.com', name: 'João', role: 'USER' });
    expect(token).toBe('jwt-assinado');
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'u1', role: 'USER' }, expect.anything());
  });

  it('rejeita senha errada', async () => {
    const service = build({
      id: 'u1',
      email: 'joao@empresa.com',
      name: 'João',
      role: 'USER',
      passwordHash: await hashPassword('senha-secreta-123'),
    });
    await expect(service.login('joao@empresa.com', 'errada')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('usa a mesma exceção para email inexistente e senha errada', async () => {
    // Mensagens distintas revelariam quais emails existem no sistema.
    const semUsuario = build(null);
    await expect(semUsuario.login('ninguem@empresa.com', 'x')).rejects.toThrow(
      'Credenciais inválidas',
    );
  });
});
