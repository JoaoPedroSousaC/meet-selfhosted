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

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';

@Controller('protected')
class TestController {
  @Get('any')
  @UseGuards(JwtAuthGuard)
  any(@CurrentUser() user: JwtPayload): JwtPayload {
    return user;
  }

  @Get('admin-only')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  adminOnly(): { ok: true } {
    return { ok: true };
  }
}

describe('JwtAuthGuard e RolesGuard', () => {
  let app: INestApplication;
  let jwt: JwtService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [TestController],
      providers: [{ provide: ConfigService, useValue: { getOrThrow: () => SECRET } }],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  function cookieFor(payload: JwtPayload): string {
    return `${SESSION_COOKIE}=${jwt.sign(payload)}`;
  }

  it('responde 401 sem cookie de sessão', async () => {
    await request(app.getHttpServer()).get('/protected/any').expect(401);
  });

  it('responde 401 com token assinado por outro segredo', async () => {
    const intruder = new JwtService({ secret: 'outro-segredo-com-mais-de-32-caracteres' });
    await request(app.getHttpServer())
      .get('/protected/any')
      .set('Cookie', `${SESSION_COOKIE}=${intruder.sign({ sub: 'u1', role: 'ADMIN' })}`)
      .expect(401);
  });

  it('injeta o usuário do token no handler', async () => {
    const res = await request(app.getHttpServer())
      .get('/protected/any')
      .set('Cookie', cookieFor({ sub: 'u1', role: 'USER' }))
      .expect(200);
    expect(res.body).toMatchObject({ sub: 'u1', role: 'USER' });
  });

  it('responde 403 quando o papel não basta', async () => {
    await request(app.getHttpServer())
      .get('/protected/admin-only')
      .set('Cookie', cookieFor({ sub: 'u1', role: 'USER' }))
      .expect(403);
  });

  it('deixa passar o papel correto', async () => {
    await request(app.getHttpServer())
      .get('/protected/admin-only')
      .set('Cookie', cookieFor({ sub: 'u1', role: 'ADMIN' }))
      .expect(200);
  });
});
