import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';

describe('POST /auth/register', () => {
  let app: INestApplication;
  const authService = { register: jest.fn(), login: jest.fn() };

  beforeEach(async () => {
    authService.register.mockReset();
    authService.login.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'segredo-de-teste-com-mais-de-32-chars' })],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: ConfigService, useValue: { getOrThrow: () => 12 } },
        { provide: UsersService, useValue: { findSafeById: jest.fn() } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const valido = {
    email: 'joao@empresa.com',
    name: 'João',
    password: 'senha-secreta-123',
  };

  it('cria a conta e devolve 201 sem o hash da senha', async () => {
    authService.register.mockResolvedValue({
      id: 'u1',
      email: valido.email,
      name: valido.name,
      role: 'USER',
    });

    const res = await request(app.getHttpServer()).post('/auth/register').send(valido).expect(201);

    expect(res.body).toEqual({ id: 'u1', email: valido.email, name: 'João', role: 'USER' });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('rejeita email malformado com 400', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ ...valido, email: 'nao-e-email' })
      .expect(400);
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('rejeita senha curta com 400', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ ...valido, password: 'curta' })
      .expect(400);
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('propaga 409 quando o email ja existe', async () => {
    const { ConflictException } = await import('@nestjs/common');
    authService.register.mockRejectedValue(new ConflictException('Email já cadastrado'));
    await request(app.getHttpServer()).post('/auth/register').send(valido).expect(409);
  });
});

describe('POST /auth/login', () => {
  let app: INestApplication;
  const authService = { register: jest.fn(), login: jest.fn() };

  beforeEach(async () => {
    authService.login.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'segredo-de-teste-com-mais-de-32-chars' })],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: ConfigService, useValue: { getOrThrow: () => 12 } },
        { provide: UsersService, useValue: { findSafeById: jest.fn() } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('devolve o usuário e grava o cookie de sessão httpOnly', async () => {
    authService.login.mockResolvedValue({
      user: { id: 'u1', email: 'joao@empresa.com', name: 'João', role: 'USER' },
      token: 'jwt-assinado',
    });

    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'joao@empresa.com', password: 'senha-secreta-123' })
      .expect(200);

    expect(res.body).toEqual({
      id: 'u1',
      email: 'joao@empresa.com',
      name: 'João',
      role: 'USER',
    });

    // O token nunca aparece no corpo — so no cookie.
    expect(JSON.stringify(res.body)).not.toContain('jwt-assinado');

    const cookie = (res.headers['set-cookie'] as unknown as string[])[0] as string;
    expect(cookie).toContain('meet_session=jwt-assinado');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
  });

  it('responde 401 para credencial invalida', async () => {
    const { UnauthorizedException } = await import('@nestjs/common');
    authService.login.mockRejectedValue(new UnauthorizedException('Credenciais inválidas'));
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'joao@empresa.com', password: 'errada' })
      .expect(401);
  });
});
