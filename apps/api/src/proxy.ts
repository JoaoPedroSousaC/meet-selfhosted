import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * A API só é alcançada através de um proxy — o nginx em produção, o Vite em
 * desenvolvimento —, e os dois ficam em rede privada (a do compose). Confiar no
 * X-Forwarded-For só deles faz o `req.ip` ser o de quem está do outro lado, e
 * não o do proxy; um cabeçalho forjado por quem chega direto, de IP público, é
 * ignorado.
 */
export const TRUSTED_PROXIES = 'loopback, linklocal, uniquelocal';

export function configureProxy(app: NestExpressApplication): void {
  app.set('trust proxy', TRUSTED_PROXIES);
}
