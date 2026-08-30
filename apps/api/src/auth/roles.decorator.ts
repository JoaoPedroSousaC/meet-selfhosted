import { SetMetadata } from '@nestjs/common';
import type { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';

export const Roles = (...papeis: Role[]): MethodDecorator => SetMetadata(ROLES_KEY, papeis);
