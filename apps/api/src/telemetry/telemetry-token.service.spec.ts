import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { TelemetryTokenService } from './telemetry-token.service';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';
const claims = { sub: 'guest:abc', name: 'Visitante', room: 'abc-defg-hij' };

describe('TelemetryTokenService', () => {
  let tokens: TelemetryTokenService;
  let jwt: JwtService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      providers: [
        TelemetryTokenService,
        { provide: ConfigService, useValue: { getOrThrow: () => SECRET } },
      ],
    }).compile();
    tokens = moduleRef.get(TelemetryTokenService);
    jwt = moduleRef.get(JwtService);
  });

  it('valida o que ele mesmo emitiu', async () => {
    const token = await tokens.issue(claims);
    await expect(tokens.verify(token)).resolves.toEqual(claims);
  });

  it('recusa um token de sessão', async () => {
    // Sem isto, qualquer usuário logado reportaria em nome de quem quisesse.
    const session = jwt.sign({ sub: 'u1', role: 'ADMIN' });
    await expect(tokens.verify(session)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('não passa como sessão', async () => {
    // O convidado recebe este token sem ter conta: se ele valesse como cookie
    // de sessão, o guard de sessão deixaria um convidado passar.
    const token = await tokens.issue(claims);
    await expect(jwt.verifyAsync(token)).rejects.toThrow();
  });

  it('recusa token vencido', async () => {
    const expired = jwt.sign(claims, { secret: `telemetry:${SECRET}`, expiresIn: -1 });
    await expect(tokens.verify(expired)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('recusa token sem a sala', async () => {
    const incomplete = jwt.sign({ sub: 'u1', name: 'Ana' }, { secret: `telemetry:${SECRET}` });
    await expect(tokens.verify(incomplete)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('recusa lixo', async () => {
    await expect(tokens.verify('nao-e-um-jwt')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
