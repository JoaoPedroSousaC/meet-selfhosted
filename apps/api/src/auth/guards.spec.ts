import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { CurrentUser } from './current-user.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';
import { SESSION_COOKIE, type JwtPayload } from './session';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';

@Controller('protegido')
class ControllerDeTeste {
  @Get('qualquer')
  @UseGuards(JwtAuthGuard)
  qualquer(@CurrentUser() user: JwtPayload): JwtPayload {
    return user;
  }

  @Get('so-admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  soAdmin(): { ok: true } {
    return { ok: true };
  }
}

describe('JwtAuthGuard e RolesGuard', () => {
  let app: INestApplication;
  let jwt: JwtService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SEGREDO })],
      controllers: [ControllerDeTeste],
      providers: [{ provide: ConfigService, useValue: { getOrThrow: () => SEGREDO } }],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  function cookieDe(payload: JwtPayload): string {
    return `${SESSION_COOKIE}=${jwt.sign(payload)}`;
  }

  it('responde 401 sem cookie de sessão', async () => {
    await request(app.getHttpServer()).get('/protegido/qualquer').expect(401);
  });

  it('responde 401 com token assinado por outro segredo', async () => {
    const intruso = new JwtService({ secret: 'outro-segredo-com-mais-de-32-caracteres' });
    await request(app.getHttpServer())
      .get('/protegido/qualquer')
      .set('Cookie', `${SESSION_COOKIE}=${intruso.sign({ sub: 'u1', role: 'ADMIN' })}`)
      .expect(401);
  });

  it('injeta o usuário do token no handler', async () => {
    const res = await request(app.getHttpServer())
      .get('/protegido/qualquer')
      .set('Cookie', cookieDe({ sub: 'u1', role: 'USER' }))
      .expect(200);
    expect(res.body).toMatchObject({ sub: 'u1', role: 'USER' });
  });

  it('responde 403 quando o papel não basta', async () => {
    await request(app.getHttpServer())
      .get('/protegido/so-admin')
      .set('Cookie', cookieDe({ sub: 'u1', role: 'USER' }))
      .expect(403);
  });

  it('deixa passar o papel correto', async () => {
    await request(app.getHttpServer())
      .get('/protegido/so-admin')
      .set('Cookie', cookieDe({ sub: 'u1', role: 'ADMIN' }))
      .expect(200);
  });
});
