import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccessToken,
  RoomServiceClient,
  WebhookReceiver,
  type Room,
  type WebhookEvent,
} from 'livekit-server-sdk';
import type { ParticipantInfo } from '@livekit/protocol';

@Injectable()
export class LivekitService {
  private readonly logger = new Logger(LivekitService.name);
  private readonly client: RoomServiceClient;

  /** URL que o navegador usa para conectar ao SFU. */
  readonly wsUrl: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly receiver: WebhookReceiver;

  constructor(config: ConfigService) {
    const internalUrl = config.getOrThrow<string>('LIVEKIT_URL');
    // O que vai para o navegador: a URL pública, se houver; senão a interna.
    this.wsUrl = config.get<string>('LIVEKIT_PUBLIC_URL') ?? internalUrl;
    this.apiKey = config.getOrThrow<string>('LIVEKIT_API_KEY');
    this.apiSecret = config.getOrThrow<string>('LIVEKIT_API_SECRET');

    // O cliente fala HTTP com o SFU pela rede interna; o navegador usa wsUrl.
    this.client = new RoomServiceClient(
      internalUrl.replace(/^ws/, 'http'),
      this.apiKey,
      this.apiSecret,
    );
    this.receiver = new WebhookReceiver(this.apiKey, this.apiSecret);
  }

  listParticipants(room: string): Promise<ParticipantInfo[]> {
    return this.client.listParticipants(room);
  }

  /**
   * Valida a assinatura e devolve o evento. O corpo precisa ser a string crua:
   * a assinatura cobre os bytes exatos, então JSON já parseado não confere.
   */
  async receiveWebhook(rawBody: string, authHeader: string | undefined): Promise<WebhookEvent> {
    try {
      return await this.receiver.receive(rawBody, authHeader);
    } catch (error) {
      throw new UnauthorizedException(`Webhook rejeitado: ${(error as Error).message}`);
    }
  }

  /** Cria a sala no SFU. auto_create é false, então toda sala nasce aqui. */
  async createRoom(name: string, maxParticipants: number): Promise<void> {
    await this.client.createRoom({ name, maxParticipants, emptyTimeout: 300 });
  }

  /** Inofensivo se a sala não existir no SFU. */
  async deleteRoom(name: string): Promise<void> {
    try {
      await this.client.deleteRoom(name);
    } catch (error) {
      // Sala inexistente no SFU (nunca teve reunião) não é erro de remoção.
      this.logger.debug(`deleteRoom ignorado para ${name}: ${(error as Error).message}`);
    }
  }

  async issueAccessToken(options: {
    identity: string;
    name: string;
    room: string;
  }): Promise<string> {
    const at = new AccessToken(this.apiKey, this.apiSecret, {
      identity: options.identity,
      name: options.name,
      ttl: '2h',
    });
    at.addGrant({
      room: options.room,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    return at.toJwt();
  }

  /** Sem nomes, lista todas as salas ativas. */
  listRooms(names?: string[]): Promise<Room[]> {
    return this.client.listRooms(names);
  }

  async isReachable(): Promise<boolean> {
    try {
      await this.listRooms();
      return true;
    } catch (error) {
      this.logger.warn(`LiveKit inacessível: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Token de observação silenciosa, só para admin.
   *
   * `hidden` faz o LiveKit não anunciar a presença desta pessoa aos demais e
   * não publicar nada dela — a invisibilidade é garantida pelo servidor, não
   * pela UI. `canPublish` e `canPublishData` false: não fala, não liga câmera,
   * não manda mensagem no chat. Só `canSubscribe`: recebe áudio e vídeo.
   */
  async issueWatchToken(options: {
    identity: string;
    name: string;
    room: string;
  }): Promise<string> {
    const at = new AccessToken(this.apiKey, this.apiSecret, {
      identity: options.identity,
      name: options.name,
      ttl: '2h',
    });
    at.addGrant({
      room: options.room,
      roomJoin: true,
      canSubscribe: true,
      canPublish: false,
      canPublishData: false,
      hidden: true,
    });
    return at.toJwt();
  }
}
