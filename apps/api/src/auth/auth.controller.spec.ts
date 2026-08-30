import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('POST /auth/register', () => {
  let app: INestApplication;
  const authService = { register: jest.fn() };

  beforeEach(async () => {
    authService.register.mockReset();
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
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
