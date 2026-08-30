import { ConfigService } from '@nestjs/config';
import { decodeJwt } from 'jose';
import { LivekitService } from './livekit.service';

const env: Record<string, string> = {
  LIVEKIT_URL: 'ws://localhost:7880',
  LIVEKIT_API_KEY: 'devkey',
  LIVEKIT_API_SECRET: 'devsecretdevsecretdevsecretdevsecret',
};

function service(): LivekitService {
  return new LivekitService({ getOrThrow: (k: string) => env[k] } as unknown as ConfigService);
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
    canUpdateOwnMetadata?: boolean;
    roomCreate?: boolean;
    roomAdmin?: boolean;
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
    // Mão levantada é atributo do próprio participante; sem este grant o
    // servidor recusa o setAttributes sem erro visível no cliente.
    expect(video.canUpdateOwnMetadata).toBe(true);

    // Participante nao administra nem cria salas: isso e do backend.
    expect(video.roomCreate).toBeFalsy();
    expect(video.roomAdmin).toBeFalsy();
  });

  it('expõe a wsUrl que o navegador deve usar, não a http', () => {
    expect(service().wsUrl).toBe('ws://localhost:7880');
  });
});
