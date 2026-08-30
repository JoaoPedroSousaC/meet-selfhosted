import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UsersService, type SafeUser } from '../users/users.service';
import type { RegisterDto } from './dto/register.dto';
import { verifyPassword } from './password';
import type { JwtPayload } from './session';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dados: RegisterDto): Promise<SafeUser> {
    if (await this.users.findByEmail(dados.email)) {
      throw new ConflictException('Email já cadastrado');
    }
    return this.users.create(dados);
  }

  async login(email: string, password: string): Promise<{ user: SafeUser; token: string }> {
    const encontrado = await this.users.findByEmail(email);

    // Mesma exceção para email inexistente e senha errada: mensagens
    // distintas revelariam quais emails existem no sistema.
    const senhaConfere =
      encontrado !== null && (await verifyPassword(encontrado.passwordHash, password));
    if (encontrado === null || !senhaConfere) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const payload: JwtPayload = { sub: encontrado.id, role: encontrado.role };
    const horas = this.config.getOrThrow<number>('SESSION_TTL_HOURS');
    const token = await this.jwt.signAsync(payload, { expiresIn: `${horas}h` });

    return {
      user: {
        id: encontrado.id,
        email: encontrado.email,
        name: encontrado.name,
        role: encontrado.role,
      },
      token,
    };
  }
}
