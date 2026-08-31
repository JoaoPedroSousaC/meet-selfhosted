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
  private readonly receptor: WebhookReceiver;

  constructor(config: ConfigService) {
    const urlInterna = config.getOrThrow<string>('LIVEKIT_URL');
    // O que vai para o navegador: a URL pública, se houver; senão a interna.
    this.wsUrl = config.get<string>('LIVEKIT_PUBLIC_URL') ?? urlInterna;
    this.apiKey = config.getOrThrow<string>('LIVEKIT_API_KEY');
    this.apiSecret = config.getOrThrow<string>('LIVEKIT_API_SECRET');

    // O cliente fala HTTP com o SFU pela rede interna; o navegador usa wsUrl.
    this.client = new RoomServiceClient(
      urlInterna.replace(/^ws/, 'http'),
      this.apiKey,
      this.apiSecret,
    );
    this.receptor = new WebhookReceiver(this.apiKey, this.apiSecret);
  }

  listParticipants(sala: string): Promise<ParticipantInfo[]> {
    return this.client.listParticipants(sala);
  }

  /**
   * Valida a assinatura e devolve o evento. O corpo precisa ser a string crua:
   * a assinatura cobre os bytes exatos, então JSON já parseado não confere.
   */
  async receberWebhook(
    corpoCru: string,
    authHeader: string | undefined,
  ): Promise<WebhookEvent> {
    try {
      return await this.receptor.receive(corpoCru, authHeader);
    } catch (erro) {
      throw new UnauthorizedException(`Webhook rejeitado: ${(erro as Error).message}`);
    }
  }

  /** Cria a sala no SFU. auto_create é false, então toda sala nasce aqui. */
  async createRoom(nome: string, maxParticipants: number): Promise<void> {
    await this.client.createRoom({ name: nome, maxParticipants, emptyTimeout: 300 });
  }

  /** Encerra a sala no SFU, desconectando todos. Inofensivo se ela não existir. */
  async deleteRoom(nome: string): Promise<void> {
    try {
      await this.client.deleteRoom(nome);
    } catch (error) {
      // Sala inexistente no SFU (nunca teve reunião) não é erro de remoção.
      this.logger.debug(`deleteRoom ignorado para ${nome}: ${(error as Error).message}`);
    }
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

  /**
   * Token de observação silenciosa, só para admin.
   *
   * `hidden` faz o LiveKit não anunciar a presença desta pessoa aos demais e
   * não publicar nada dela — a invisibilidade é garantida pelo servidor, não
   * pela UI. `canPublish` e `canPublishData` false: não fala, não liga câmera,
   * não manda mensagem no chat. Só `canSubscribe`: recebe áudio e vídeo.
   */
  async issueWatchToken(opcoes: {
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
      canSubscribe: true,
      canPublish: false,
      canPublishData: false,
      hidden: true,
    });
    return at.toJwt();
  }
}
