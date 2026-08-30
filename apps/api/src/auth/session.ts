import type { Role } from '@prisma/client';

export const SESSION_COOKIE = 'meet_session';

export type JwtPayload = {
  sub: string;
  role: Role;
};
