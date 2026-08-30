import { SetMetadata, type CustomDecorator } from '@nestjs/common';
import type { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';

// CustomDecorator, e nao MethodDecorator: o painel aplica @Roles na classe
// inteira, e o RolesGuard ja le metadados de handler e de classe.
export const Roles = (...papeis: Role[]): CustomDecorator<string> =>
  SetMetadata(ROLES_KEY, papeis);
