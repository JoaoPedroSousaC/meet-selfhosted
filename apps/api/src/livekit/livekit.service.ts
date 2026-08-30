import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RoomServiceClient, type Room } from 'livekit-server-sdk';

@Injectable()
export class LivekitService {
  private readonly logger = new Logger(LivekitService.name);
  private readonly client: RoomServiceClient;

  constructor(config: ConfigService) {
    // O cliente fala HTTP com a API do servidor; o navegador é quem usa ws://.
    const httpUrl = config.getOrThrow<string>('LIVEKIT_URL').replace(/^ws/, 'http');
    this.client = new RoomServiceClient(
      httpUrl,
      config.getOrThrow<string>('LIVEKIT_API_KEY'),
      config.getOrThrow<string>('LIVEKIT_API_SECRET'),
    );
  }

  listRooms(): Promise<Room[]> {
    return this.client.listRooms();
  }

  /** True se o SFU responde e aceita nossas credenciais. */
  async isReachable(): Promise<boolean> {
    try {
      await this.listRooms();
      return true;
    } catch (error) {
      this.logger.warn(`LiveKit inacessível: ${(error as Error).message}`);
      return false;
    }
  }
}
