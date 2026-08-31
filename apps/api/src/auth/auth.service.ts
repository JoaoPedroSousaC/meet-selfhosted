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

  async register(dto: RegisterDto): Promise<SafeUser> {
    if (await this.users.findByEmail(dto.email)) {
      throw new ConflictException('Email já cadastrado');
    }
    return this.users.create(dto);
  }

  async login(email: string, password: string): Promise<{ user: SafeUser; token: string }> {
    const found = await this.users.findByEmail(email);

    // Mesma exceção para email inexistente e senha errada: mensagens
    // distintas revelariam quais emails existem no sistema.
    const passwordMatches = found !== null && (await verifyPassword(found.passwordHash, password));
    if (found === null || !passwordMatches) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const payload: JwtPayload = { sub: found.id, role: found.role };
    const hours = this.config.getOrThrow<number>('SESSION_TTL_HOURS');
    const token = await this.jwt.signAsync(payload, { expiresIn: `${hours}h` });

    return {
      user: {
        id: found.id,
        email: found.email,
        name: found.name,
        role: found.role,
      },
      token,
    };
  }
}
