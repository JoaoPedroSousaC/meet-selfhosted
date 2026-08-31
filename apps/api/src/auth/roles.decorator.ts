import { SetMetadata, type CustomDecorator } from '@nestjs/common';
import type { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';

// CustomDecorator, e não MethodDecorator: o painel aplica @Roles na classe
// inteira, e o RolesGuard já lê metadados de handler e de classe.
export const Roles = (...roles: Role[]): CustomDecorator<string> => SetMetadata(ROLES_KEY, roles);
