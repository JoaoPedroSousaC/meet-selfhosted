import { Injectable } from '@nestjs/common';
import type { Role, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword } from '../auth/password';

/** Projeção segura de User: o que pode sair da API. Nunca inclui passwordHash. */
export type SafeUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
};

const CAMPOS_SEGUROS = { id: true, email: true, name: true, role: true } as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { email, deletedAt: null } });
  }

  findSafeById(id: string): Promise<SafeUser | null> {
    return this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: CAMPOS_SEGUROS,
    });
  }

  async create(dados: {
    email: string;
    name: string;
    password: string;
    role?: Role;
  }): Promise<SafeUser> {
    return this.prisma.user.create({
      data: {
        email: dados.email,
        name: dados.name,
        passwordHash: await hashPassword(dados.password),
        ...(dados.role ? { role: dados.role } : {}),
      },
      select: CAMPOS_SEGUROS,
    });
  }
}
