import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { RoomServiceClient } from 'livekit-server-sdk';
import { LivekitService } from './livekit.service';

jest.mock('livekit-server-sdk');

const env: Record<string, string> = {
  LIVEKIT_URL: 'ws://localhost:7880',
  LIVEKIT_API_KEY: 'devkey',
  LIVEKIT_API_SECRET: 'devsecretdevsecretdevsecretdevsecret',
};

describe('LivekitService', () => {
  const listRooms = jest.fn();

  async function build(): Promise<LivekitService> {
    (RoomServiceClient as unknown as jest.Mock).mockImplementation(() => ({ listRooms }));
    const moduleRef = await Test.createTestingModule({
      providers: [
        LivekitService,
        {
          provide: ConfigService,
          useValue: { getOrThrow: (k: string) => env[k], get: (k: string) => env[k] },
        },
      ],
    }).compile();
    return moduleRef.get(LivekitService);
  }

  beforeEach(() => listRooms.mockReset());

  it('converte a URL ws:// para http:// ao falar com a API do servidor', async () => {
    await build();
    expect(RoomServiceClient).toHaveBeenCalledWith(
      'http://localhost:7880',
      'devkey',
      'devsecretdevsecretdevsecretdevsecret',
    );
  });

  it('isReachable devolve true quando o servidor responde', async () => {
    listRooms.mockResolvedValue([]);
    await expect((await build()).isReachable()).resolves.toBe(true);
  });

  it('isReachable devolve false quando o servidor recusa as credenciais', async () => {
    listRooms.mockRejectedValue(new Error('401 unauthorized'));
    await expect((await build()).isReachable()).resolves.toBe(false);
  });
});
