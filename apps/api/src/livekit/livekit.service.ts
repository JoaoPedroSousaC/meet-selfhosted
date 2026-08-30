import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessToken, RoomServiceClient, type Room } from 'livekit-server-sdk';

@Injectable()
export class LivekitService {
  private readonly logger = new Logger(LivekitService.name);
  private readonly client: RoomServiceClient;

  /** URL que o navegador usa para conectar ao SFU. */
  readonly wsUrl: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  constructor(config: ConfigService) {
    this.wsUrl = config.getOrThrow<string>('LIVEKIT_URL');
    this.apiKey = config.getOrThrow<string>('LIVEKIT_API_KEY');
    this.apiSecret = config.getOrThrow<string>('LIVEKIT_API_SECRET');

    // O cliente fala HTTP com a API do servidor; o navegador é quem usa ws://.
    this.client = new RoomServiceClient(
      this.wsUrl.replace(/^ws/, 'http'),
      this.apiKey,
      this.apiSecret,
    );
  }

  /** Cria a sala no SFU. auto_create é false, então toda sala nasce aqui. */
  async createRoom(nome: string, maxParticipants: number): Promise<void> {
    await this.client.createRoom({ name: nome, maxParticipants, emptyTimeout: 300 });
  }

  /** Assina o token que o navegador apresenta ao SFU. */
  async issueAccessToken(opcoes: {
    identity: string;
    name: string;
    room: string;
  }): Promise<string> {
    const at = new AccessToken(this.apiKey, this.apiSecret, {
      identity: opcoes.identity,
      name: opcoes.name,
      ttl: '2h',
    });
    at.addGrant({
      room: opcoes.room,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      // Necessário para o participante marcar a própria mão levantada: o
      // atributo é gravado pelo cliente e sincronizado pelo servidor, e sem
      // este grant o setAttributes é recusado silenciosamente.
      canUpdateOwnMetadata: true,
    });
    return at.toJwt();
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
