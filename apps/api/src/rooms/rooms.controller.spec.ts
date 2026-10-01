import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { UsersService } from '../users/users.service';
import { LivekitService } from '../livekit/livekit.service';
import { SESSION_COOKIE } from '../auth/session';
import { LogService } from '../dashboard/log.service';
import { TelemetryTokenService } from '../telemetry/telemetry-token.service';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';

const telemetryTokens = { issue: jest.fn().mockResolvedValue('jwt-de-telemetria') };

describe('RoomsController', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const rooms = { create: jest.fn(), listMine: jest.fn(), findBySlug: jest.fn() };
  const users = { findSafeById: jest.fn() };
  const livekit = { issueAccessToken: jest.fn(), wsUrl: 'ws://localhost:7880' };

  beforeEach(async () => {
    rooms.create.mockReset();
    rooms.listMine.mockReset();
    rooms.findBySlug.mockReset();
    users.findSafeById.mockReset();
    livekit.issueAccessToken.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [RoomsController],
      providers: [
        { provide: RoomsService, useValue: rooms },
        { provide: UsersService, useValue: users },
        { provide: LivekitService, useValue: livekit },
        { provide: LogService, useValue: { recordObservation: jest.fn() } },
        { provide: TelemetryTokenService, useValue: telemetryTokens },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  function session(): string {
    return `${SESSION_COOKIE}=${jwt.sign({ sub: 'u1', role: 'USER' })}`;
  }

  it('recusa criar sala sem sessão', async () => {
    await request(app.getHttpServer()).post('/rooms').send({ name: 'Daily' }).expect(401);
    expect(rooms.create).not.toHaveBeenCalled();
  });

  it('cria a sala em nome do usuário da sessão', async () => {
    rooms.create.mockResolvedValue({
      id: 'r1',
      slug: 'abc-defg-hij',
      name: 'Daily',
      createdAt: '2026-08-30T12:00:00.000Z',
    });

    const res = await request(app.getHttpServer())
      .post('/rooms')
      .set('Cookie', session())
      .send({ name: 'Daily' })
      .expect(201);

    expect(res.body.slug).toBe('abc-defg-hij');
    expect(rooms.create).toHaveBeenCalledWith('u1', 'Daily');
  });

  it('rejeita nome vazio com 400', async () => {
    await request(app.getHttpServer())
      .post('/rooms')
      .set('Cookie', session())
      .send({ name: '' })
      .expect(400);
    expect(rooms.create).not.toHaveBeenCalled();
  });

  it('lista apenas as salas do usuário da sessão', async () => {
    rooms.listMine.mockResolvedValue([]);
    await request(app.getHttpServer()).get('/rooms').set('Cookie', session()).expect(200);
    expect(rooms.listMine).toHaveBeenCalledWith('u1');
  });
});

describe('POST /rooms/:slug/token', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const rooms = { create: jest.fn(), listMine: jest.fn(), findBySlug: jest.fn() };
  const users = { findSafeById: jest.fn() };
  const livekit = {
    issueAccessToken: jest.fn(),
    createRoom: jest.fn().mockResolvedValue(undefined),
    wsUrl: 'ws://localhost:7880',
  };

  beforeEach(async () => {
    rooms.findBySlug.mockReset();
    users.findSafeById.mockReset();
    livekit.issueAccessToken.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [RoomsController],
      providers: [
        { provide: RoomsService, useValue: rooms },
        { provide: UsersService, useValue: users },
        { provide: LivekitService, useValue: livekit },
        { provide: LogService, useValue: { recordObservation: jest.fn() } },
        { provide: TelemetryTokenService, useValue: telemetryTokens },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  function session(): string {
    return `${SESSION_COOKIE}=${jwt.sign({ sub: 'u1', role: 'USER' })}`;
  }

  it('recusa sem sessão', async () => {
    await request(app.getHttpServer()).post('/rooms/abc-defg-hij/token').expect(401);
  });

  it('responde 404 quando a sala não existe', async () => {
    rooms.findBySlug.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/rooms/nao-existe-ok/token')
      .set('Cookie', session())
      .expect(404);
  });

  it('devolve token e wsUrl, e nunca a api secret', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    users.findSafeById.mockResolvedValue({
      id: 'u1',
      email: 'joao@empresa.com',
      name: 'João',
      role: 'USER',
    });
    livekit.issueAccessToken.mockResolvedValue('jwt-do-livekit');

    const res = await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/token')
      .set('Cookie', session())
      .expect(200);

    expect(res.body).toEqual({
      token: 'jwt-do-livekit',
      wsUrl: 'ws://localhost:7880',
      telemetryToken: 'jwt-de-telemetria',
    });
    expect(JSON.stringify(res.body)).not.toContain('devsecret');

    // A identity é o id do usuário, nunca um nome digitado: é o que torna o
    // log de auditoria rastreável a uma pessoa real.
    expect(livekit.issueAccessToken).toHaveBeenCalledWith({
      identity: 'u1',
      name: 'João',
      room: 'abc-defg-hij',
    });
  });

  it('garante a sala no SFU antes de emitir o token', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    users.findSafeById.mockResolvedValue({ id: 'u1', name: 'João', email: 'a@b.c', role: 'USER' });
    livekit.issueAccessToken.mockResolvedValue('jwt');

    await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/token')
      .set('Cookie', session())
      .expect(200);

    expect(livekit.createRoom).toHaveBeenCalledWith('abc-defg-hij', 25);
  });

  it('emite o token de telemetria para a mesma identity e sala', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    users.findSafeById.mockResolvedValue({ id: 'u1', name: 'João', email: 'a@b.c', role: 'USER' });
    livekit.issueAccessToken.mockResolvedValue('jwt');
    telemetryTokens.issue.mockClear();

    await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/token')
      .set('Cookie', session())
      .expect(200);

    expect(telemetryTokens.issue).toHaveBeenCalledWith({
      sub: 'u1',
      name: 'João',
      room: 'abc-defg-hij',
    });
  });
});

describe('POST /rooms/:slug/guest-token', () => {
  let app: INestApplication;
  const rooms = { create: jest.fn(), listMine: jest.fn(), findBySlug: jest.fn() };
  const users = { findSafeById: jest.fn() };
  const livekit = {
    issueAccessToken: jest.fn(),
    createRoom: jest.fn().mockResolvedValue(undefined),
    wsUrl: 'ws://localhost:7880',
  };

  beforeEach(async () => {
    rooms.findBySlug.mockReset();
    livekit.issueAccessToken.mockReset();
    livekit.createRoom.mockClear();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [RoomsController],
      providers: [
        { provide: RoomsService, useValue: rooms },
        { provide: UsersService, useValue: users },
        { provide: LivekitService, useValue: livekit },
        { provide: LogService, useValue: { recordObservation: jest.fn() } },
        { provide: TelemetryTokenService, useValue: telemetryTokens },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('deixa entrar sem sessão, só com o nome', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    livekit.issueAccessToken.mockResolvedValue('jwt-de-convidado');

    const res = await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/guest-token')
      .send({ name: 'Visitante' })
      .expect(200);

    expect(res.body).toEqual({
      token: 'jwt-de-convidado',
      wsUrl: 'ws://localhost:7880',
      telemetryToken: 'jwt-de-telemetria',
    });
  });

  it('o token de telemetria leva a mesma identity do token do LiveKit', async () => {
    // Identities diferentes fariam a telemetria do convidado não casar com a
    // presença dele na reunião.
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    livekit.issueAccessToken.mockResolvedValue('jwt');
    telemetryTokens.issue.mockClear();

    await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/guest-token')
      .send({ name: 'Visitante' })
      .expect(200);

    const livekitArgs = livekit.issueAccessToken.mock.calls[0]?.[0] as { identity: string };
    expect(telemetryTokens.issue).toHaveBeenCalledWith({
      sub: livekitArgs.identity,
      name: 'Visitante',
      room: 'abc-defg-hij',
    });
  });

  it('marca a identity com o prefixo de convidado', async () => {
    // É o que permite ao painel distinguir convidado de usuário verificado.
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    livekit.issueAccessToken.mockResolvedValue('jwt');

    await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/guest-token')
      .send({ name: 'Visitante' })
      .expect(200);

    const args = livekit.issueAccessToken.mock.calls[0]?.[0] as {
      identity: string;
      name: string;
    };
    expect(args.identity.startsWith('guest:')).toBe(true);
    expect(args.name).toBe('Visitante');
  });

  it('gera identity diferente a cada entrada', async () => {
    // O LiveKit exige identity única por sala; reaproveitar expulsaria o outro.
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    livekit.issueAccessToken.mockResolvedValue('jwt');

    for (const name of ['A', 'B']) {
      await request(app.getHttpServer())
        .post('/rooms/abc-defg-hij/guest-token')
        .send({ name })
        .expect(200);
    }

    const [first, second] = livekit.issueAccessToken.mock.calls.map(
      (c) => (c[0] as { identity: string }).identity,
    );
    expect(first).not.toBe(second);
  });

  it('responde 404 para sala inexistente', async () => {
    rooms.findBySlug.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/rooms/aaa-bbbb-ccc/guest-token')
      .send({ name: 'Visitante' })
      .expect(404);
  });

  it('rejeita nome vazio com 400', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/guest-token')
      .send({ name: '   ' })
      .expect(400);
    expect(livekit.issueAccessToken).not.toHaveBeenCalled();
  });
});

describe('POST /rooms/:slug/watch-token', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const rooms = { create: jest.fn(), listMine: jest.fn(), findBySlug: jest.fn() };
  const users = { findSafeById: jest.fn() };
  const livekit = { issueWatchToken: jest.fn(), wsUrl: 'ws://localhost:7880' };

  beforeEach(async () => {
    rooms.findBySlug.mockReset();
    users.findSafeById.mockReset();
    livekit.issueWatchToken.mockReset();
    telemetryTokens.issue.mockClear();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [RoomsController],
      providers: [
        { provide: RoomsService, useValue: rooms },
        { provide: UsersService, useValue: users },
        { provide: LivekitService, useValue: livekit },
        { provide: LogService, useValue: { recordObservation: jest.fn() } },
        { provide: TelemetryTokenService, useValue: telemetryTokens },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  function session(role: 'ADMIN' | 'USER'): string {
    return `${SESSION_COOKIE}=${jwt.sign({ sub: 'u1', role })}`;
  }

  it('recusa sem sessão', async () => {
    await request(app.getHttpServer()).post('/rooms/abc-defg-hij/watch-token').expect(401);
  });

  it('recusa um USER comum com 403', async () => {
    // Observação silenciosa é privilégio de admin. Se um USER pudesse pedir
    // este token, qualquer pessoa espionaria qualquer sala.
    await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/watch-token')
      .set('Cookie', session('USER'))
      .expect(403);
    expect(livekit.issueWatchToken).not.toHaveBeenCalled();
  });

  it('emite o token de observação para ADMIN, com identity marcada', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', name: 'Daily' });
    users.findSafeById.mockResolvedValue({
      id: 'u1',
      email: 'admin@mail.com',
      name: 'Fiscal',
      role: 'ADMIN',
    });
    livekit.issueWatchToken.mockResolvedValue('jwt-de-observador');

    const res = await request(app.getHttpServer())
      .post('/rooms/abc-defg-hij/watch-token')
      .set('Cookie', session('ADMIN'))
      .expect(200);

    expect(res.body).toEqual({ token: 'jwt-de-observador', wsUrl: 'ws://localhost:7880' });
    // O observador não é participante: não reporta telemetria.
    expect(telemetryTokens.issue).not.toHaveBeenCalled();
    expect(livekit.issueWatchToken).toHaveBeenCalledWith({
      identity: 'observer:u1',
      name: 'Fiscal',
      room: 'abc-defg-hij',
    });
  });

  it('responde 404 para sala inexistente', async () => {
    rooms.findBySlug.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/rooms/aaa-bbbb-ccc/watch-token')
      .set('Cookie', session('ADMIN'))
      .expect(404);
  });
});

describe('DELETE /rooms/:slug', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const rooms = {
    create: jest.fn(),
    listMine: jest.fn(),
    findBySlug: jest.fn(),
    remove: jest.fn(),
  };
  const users = { findSafeById: jest.fn() };
  const livekit = { issueAccessToken: jest.fn(), wsUrl: 'ws://localhost:7880' };

  beforeEach(async () => {
    rooms.findBySlug.mockReset();
    rooms.remove.mockReset().mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [RoomsController],
      providers: [
        { provide: RoomsService, useValue: rooms },
        { provide: UsersService, useValue: users },
        { provide: LivekitService, useValue: livekit },
        { provide: LogService, useValue: { recordObservation: jest.fn() } },
        { provide: TelemetryTokenService, useValue: telemetryTokens },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  function session(sub: string, role: 'ADMIN' | 'USER'): string {
    return `${SESSION_COOKIE}=${jwt.sign({ sub, role })}`;
  }

  it('recusa sem sessão', async () => {
    await request(app.getHttpServer()).delete('/rooms/abc-defg-hij').expect(401);
  });

  it('deixa o criador remover a própria sala', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', createdById: 'u1' });
    await request(app.getHttpServer())
      .delete('/rooms/abc-defg-hij')
      .set('Cookie', session('u1', 'USER'))
      .expect(204);
    expect(rooms.remove).toHaveBeenCalledWith('abc-defg-hij');
  });

  it('deixa um ADMIN remover a sala de outra pessoa', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', createdById: 'outro' });
    await request(app.getHttpServer())
      .delete('/rooms/abc-defg-hij')
      .set('Cookie', session('admin1', 'ADMIN'))
      .expect(204);
    expect(rooms.remove).toHaveBeenCalledWith('abc-defg-hij');
  });

  it('recusa um USER removendo sala que não é dele com 403', async () => {
    rooms.findBySlug.mockResolvedValue({ id: 'r1', slug: 'abc-defg-hij', createdById: 'outro' });
    await request(app.getHttpServer())
      .delete('/rooms/abc-defg-hij')
      .set('Cookie', session('u1', 'USER'))
      .expect(403);
    expect(rooms.remove).not.toHaveBeenCalled();
  });

  it('responde 404 para sala inexistente', async () => {
    rooms.findBySlug.mockResolvedValue(null);
    await request(app.getHttpServer())
      .delete('/rooms/aaa-bbbb-ccc')
      .set('Cookie', session('u1', 'ADMIN'))
      .expect(404);
  });
});
