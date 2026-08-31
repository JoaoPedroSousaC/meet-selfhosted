import { ConfigService } from '@nestjs/config';
import { decodeJwt } from 'jose';
import { LivekitService } from './livekit.service';

const env: Record<string, string> = {
  LIVEKIT_URL: 'ws://localhost:7880',
  LIVEKIT_API_KEY: 'devkey',
  LIVEKIT_API_SECRET: 'devsecretdevsecretdevsecretdevsecret',
};

function service(): LivekitService {
  return new LivekitService({
    getOrThrow: (k: string) => env[k],
    get: (k: string) => env[k],
  } as unknown as ConfigService);
}

type Claims = {
  sub?: string;
  name?: string;
  video?: {
    room?: string;
    roomJoin?: boolean;
    canPublish?: boolean;
    canSubscribe?: boolean;
    canPublishData?: boolean;
    roomCreate?: boolean;
    roomAdmin?: boolean;
    canUpdateOwnMetadata?: boolean;
    hidden?: boolean;
  };
};

describe('LivekitService.issueAccessToken', () => {
  it('assina um token com identity, nome e a sala pedida', async () => {
    const token = await service().issueAccessToken({
      identity: 'user-uuid-1',
      name: 'João',
      room: 'abc-defg-hij',
    });
    const claims = decodeJwt(token) as Claims;

    expect(claims.sub).toBe('user-uuid-1');
    expect(claims.name).toBe('João');
    expect(claims.video?.room).toBe('abc-defg-hij');
  });

  it('concede exatamente os grants de participante', async () => {
    const token = await service().issueAccessToken({
      identity: 'user-uuid-1',
      name: 'João',
      room: 'abc-defg-hij',
    });
    const video = (decodeJwt(token) as Claims).video ?? {};

    expect(video.roomJoin).toBe(true);
    expect(video.canPublish).toBe(true);
    expect(video.canSubscribe).toBe(true);
    expect(video.canPublishData).toBe(true);

    // Participante não administra nem cria salas: isso é do backend. E não
    // altera os próprios metadados: nada no produto depende disso.
    expect(video.roomCreate).toBeFalsy();
    expect(video.roomAdmin).toBeFalsy();
    expect(video.canUpdateOwnMetadata).toBeFalsy();
  });

  it('expõe a wsUrl que o navegador deve usar, não a http', () => {
    expect(service().wsUrl).toBe('ws://localhost:7880');
  });
});

describe('LivekitService.issueWatchToken', () => {
  it('assina um token invisível, sem publicar, só assinando', async () => {
    const token = await service().issueWatchToken({
      identity: 'observer:u1',
      name: 'Fiscal',
      room: 'abc-defg-hij',
    });
    const claims = decodeJwt(token) as Claims;
    const video = claims.video ?? {};

    expect(video.room).toBe('abc-defg-hij');
    expect(video.roomJoin).toBe(true);
    // Recebe áudio e vídeo...
    expect(video.canSubscribe).toBe(true);
    // ...mas não publica nada: sem câmera, sem microfone, sem chat.
    expect(video.canPublish).toBe(false);
    expect(video.canPublishData).toBe(false);
    // E é invisível: o LiveKit não anuncia sua presença aos participantes.
    expect(video.hidden).toBe(true);
  });
});

describe('URL pública do SFU', () => {
  it('entrega ao navegador a LIVEKIT_PUBLIC_URL quando definida', () => {
    const s = new LivekitService({
      getOrThrow: (k: string) =>
        ({
          LIVEKIT_URL: 'ws://livekit:7880',
          LIVEKIT_API_KEY: 'k',
          LIVEKIT_API_SECRET: 'devsecretdevsecretdevsecretdevsecret',
        })[k],
      get: (k: string) => (k === 'LIVEKIT_PUBLIC_URL' ? 'wss://meet.exemplo.com' : undefined),
    } as never);
    // A API fala com livekit:7880 internamente, mas o navegador recebe o domínio.
    expect(s.wsUrl).toBe('wss://meet.exemplo.com');
  });

  it('cai para a URL interna quando não há pública (dev)', () => {
    const s = new LivekitService({
      getOrThrow: (k: string) =>
        ({
          LIVEKIT_URL: 'ws://localhost:7880',
          LIVEKIT_API_KEY: 'k',
          LIVEKIT_API_SECRET: 'devsecretdevsecretdevsecretdevsecret',
        })[k],
      get: () => undefined,
    } as never);
    expect(s.wsUrl).toBe('ws://localhost:7880');
  });
});
