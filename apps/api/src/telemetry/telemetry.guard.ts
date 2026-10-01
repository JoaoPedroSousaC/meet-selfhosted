import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { TelemetryTokenService, type TelemetryClaims } from './telemetry-token.service';

export type TelemetryRequest = Request & { telemetry: TelemetryClaims };

/**
 * Guard, e não uma checagem dentro do handler: guards rodam antes dos pipes,
 * então quem não tem token recebe 401 sem que o corpo chegue a ser validado.
 */
@Injectable()
export class TelemetryGuard implements CanActivate {
  constructor(private readonly tokens: TelemetryTokenService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { telemetry?: TelemetryClaims }>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Token de telemetria ausente');
    }
    req.telemetry = await this.tokens.verify(token);
    return true;
  }
}
