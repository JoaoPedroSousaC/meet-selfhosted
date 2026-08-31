import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { PainelController } from './painel.controller';
import { PainelService } from './painel.service';
import { LivekitService } from '../livekit/livekit.service';
import { SESSION_COOKIE } from '../auth/session';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';

describe('PainelController', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const painel = { salasAtivas: jest.fn(), historico: jest.fn() };
  const livekit = { issueAccessToken: jest.fn() };

  beforeEach(async () => {
    painel.salasAtivas.mockReset().mockResolvedValue([]);
    painel.historico.mockReset().mockResolvedValue([]);
    livekit.issueAccessToken.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SEGREDO })],
      controllers: [PainelController],
      providers: [
        { provide: PainelService, useValue: painel },
        { provide: LivekitService, useValue: livekit },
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

  function sessao(role: 'ADMIN' | 'USER'): string {
    return `${SESSION_COOKIE}=${jwt.sign({ sub: 'u1', role })}`;
  }

  it('recusa sem sessão', async () => {
    await request(app.getHttpServer()).get('/admin/salas-ativas').expect(401);
  });

  it('recusa papel USER com 403', async () => {
    // Saber quem está reunido com quem já é informação sensível.
    await request(app.getHttpServer())
      .get('/admin/salas-ativas')
      .set('Cookie', sessao('USER'))
      .expect(403);
    expect(painel.salasAtivas).not.toHaveBeenCalled();
  });

  it('devolve as salas ativas para ADMIN', async () => {
    painel.salasAtivas.mockResolvedValue([
      {
        nome: 'abc-defg-hij',
        sid: 'RM_1',
        participantes: 2,
        observadores: 1,
        desde: '2026-08-30T12:00:00.000Z',
        pessoas: [
          {
            identity: 'u1',
            nome: 'Ana',
            convidado: false,
            camera: true,
            microfone: false,
            tela: false,
          },
        ],
      },
    ]);

    const res = await request(app.getHttpServer())
      .get('/admin/salas-ativas')
      .set('Cookie', sessao('ADMIN'))
      .expect(200);

    expect(res.body[0].participantes).toBe(2);
    expect(res.body[0].pessoas[0].microfone).toBe(false);
    expect(res.body[0].pessoas[0].convidado).toBe(false);
  });

  it('nunca emite token do LiveKit', async () => {
    // Controle não pode virar escuta de reunião. Se um dia alguém acrescentar
    // emissão de token no painel, este teste quebra.
    await request(app.getHttpServer())
      .get('/admin/salas-ativas')
      .set('Cookie', sessao('ADMIN'))
      .expect(200);
    await request(app.getHttpServer())
      .get('/admin/historico')
      .set('Cookie', sessao('ADMIN'))
      .expect(200);

    expect(livekit.issueAccessToken).not.toHaveBeenCalled();
  });

  it('devolve o histórico para ADMIN', async () => {
    painel.historico.mockResolvedValue([
      {
        id: 's1',
        sala: 'abc-defg-hij',
        inicio: '2026-08-30T12:00:00.000Z',
        fim: '2026-08-30T13:00:00.000Z',
        duracaoMinutos: 60,
        picoParticipantes: 3,
        participacoes: [],
      },
    ]);

    const res = await request(app.getHttpServer())
      .get('/admin/historico')
      .set('Cookie', sessao('ADMIN'))
      .expect(200);

    expect(res.body[0].duracaoMinutos).toBe(60);
  });
});
