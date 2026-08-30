import { ConflictException, Injectable } from '@nestjs/common';
import { UsersService, type SafeUser } from '../users/users.service';
import type { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService) {}

  async register(dados: RegisterDto): Promise<SafeUser> {
    if (await this.users.findByEmail(dados.email)) {
      throw new ConflictException('Email já cadastrado');
    }
    return this.users.create(dados);
  }
}
