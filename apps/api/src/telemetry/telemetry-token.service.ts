import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

export type TelemetryClaims = {
  /** A identity do LiveKit: id do usuário, ou `guest:…` para convidado. */
  sub: string;
  name: string;
  room: string;
};

/** Maior que os 2 h do token do LiveKit: reunião longa não pode ficar cega. */
const TTL = '12h';

/**
 * Credencial estreita: só autoriza reportar telemetria, e só em nome de uma
 * identity numa sala. Existe porque o convidado não tem sessão, e porque o
 * token do LiveKit vence em 2 h sem que o cliente tenha acesso ao renovado.
 */
@Injectable()
export class TelemetryTokenService {
  private readonly secret: string;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    // Chave derivada, e não o JWT_SECRET puro: com chaves diferentes, um token
    // de telemetria não passa como cookie de sessão nem o contrário — sem
    // depender de alguém lembrar de checar um campo.
    this.secret = `telemetry:${config.getOrThrow<string>('JWT_SECRET')}`;
  }

  issue(claims: TelemetryClaims): Promise<string> {
    return this.jwt.signAsync(
      { sub: claims.sub, name: claims.name, room: claims.room },
      { secret: this.secret, expiresIn: TTL },
    );
  }

  async verify(token: string): Promise<TelemetryClaims> {
    try {
      const payload = await this.jwt.verifyAsync<Partial<TelemetryClaims>>(token, {
        secret: this.secret,
      });
      if (
        typeof payload.sub !== 'string' ||
        typeof payload.name !== 'string' ||
        typeof payload.room !== 'string'
      ) {
        throw new Error('token incompleto');
      }
      return { sub: payload.sub, name: payload.name, room: payload.room };
    } catch {
      throw new UnauthorizedException('Token de telemetria inválido ou expirado');
    }
  }
}
