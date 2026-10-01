import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { createGuestIdentity, createObserverIdentity } from '@meet/shared';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { JwtPayload } from '../auth/session';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { LivekitService } from '../livekit/livekit.service';
import { LogService } from '../dashboard/log.service';
import { TelemetryTokenService } from '../telemetry/telemetry-token.service';
import { UsersService } from '../users/users.service';
import { createRoomSchema, type CreateRoomDto } from './dto/create-room.dto';
import { guestTokenSchema, type GuestTokenDto } from './dto/guest-token.dto';
import { MAX_PARTICIPANTS, RoomsService, type RoomView } from './rooms.service';

@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly users: UsersService,
    private readonly livekit: LivekitService,
    private readonly log: LogService,
    private readonly telemetryTokens: TelemetryTokenService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  // Pipe no parâmetro, não com @UsePipes no método: @UsePipes aplica o pipe a
  // TODOS os argumentos, e o @CurrentUser seria validado contra o schema do body.
  create(
    @CurrentUser() current: JwtPayload,
    @Body(new ZodValidationPipe(createRoomSchema)) dto: CreateRoomDto,
  ): Promise<RoomView> {
    return this.rooms.create(current.sub, dto.name);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  listMine(@CurrentUser() current: JwtPayload): Promise<RoomView[]> {
    return this.rooms.listMine(current.sub);
  }

  @Delete(':slug')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() current: JwtPayload, @Param('slug') slug: string): Promise<void> {
    const room = await this.rooms.findBySlug(slug);
    if (!room) {
      throw new NotFoundException('Sala não encontrada');
    }
    const isOwner = room.createdById === current.sub;
    const isAdmin = current.role === 'ADMIN';
    if (!isOwner && !isAdmin) {
      throw new ForbiddenException('Só o criador da sala ou um administrador pode removê-la');
    }
    await this.rooms.remove(slug);
  }

  @Post(':slug/token')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async token(
    @CurrentUser() current: JwtPayload,
    @Param('slug') slug: string,
  ): Promise<{ token: string; wsUrl: string; telemetryToken: string }> {
    const room = await this.rooms.findBySlug(slug);
    if (!room) {
      throw new NotFoundException('Sala não encontrada');
    }
    const user = await this.users.findSafeById(current.sub);
    if (!user) {
      throw new UnauthorizedException('Sessão inválida');
    }

    // O SFU apaga a sala quando ela fica vazia ("departure timeout"), e
    // auto_create é false. Sem recriar aqui, quem abrisse um link de uma sala
    // que esvaziou receberia "requested room does not exist" e nunca entraria.
    // CreateRoom sobre sala existente é inofensivo.
    await this.livekit.createRoom(room.slug, MAX_PARTICIPANTS);
    const token = await this.livekit.issueAccessToken({
      identity: user.id,
      name: user.name,
      room: room.slug,
    });
    const telemetryToken = await this.telemetryTokens.issue({
      sub: user.id,
      name: user.name,
      room: room.slug,
    });
    return { token, wsUrl: this.livekit.wsUrl, telemetryToken };
  }

  /**
   * Entrar para observar em silêncio — só ADMIN. A pessoa fica invisível aos
   * participantes, recebe áudio e vídeo, e não publica nada. A identity leva
   * o prefixo de observador para o log registrar quem observou.
   */
  @Post(':slug/watch-token')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async watchToken(
    @CurrentUser() current: JwtPayload,
    @Param('slug') slug: string,
  ): Promise<{ token: string; wsUrl: string }> {
    const room = await this.rooms.findBySlug(slug);
    if (!room) {
      throw new NotFoundException('Sala não encontrada');
    }
    const user = await this.users.findSafeById(current.sub);
    if (!user) {
      throw new UnauthorizedException('Sessão inválida');
    }
    // Registra a observação antes de entregar o token: o rastro de quem
    // observou o quê existe mesmo que o admin nunca chegue a conectar.
    await this.log.recordObservation(room.slug, user.id, user.name);

    const token = await this.livekit.issueWatchToken({
      identity: createObserverIdentity(user.id),
      name: user.name,
      room: room.slug,
    });
    return { token, wsUrl: this.livekit.wsUrl };
  }

  /**
   * Entrada sem conta: a pessoa só digita o nome. A identity recebe o prefixo
   * de convidado, e é nova a cada entrada — o LiveKit exige identity única por
   * sala, e reaproveitá-la expulsaria quem já estivesse dentro.
   */
  @Post(':slug/guest-token')
  @HttpCode(HttpStatus.OK)
  async guestToken(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(guestTokenSchema)) dto: GuestTokenDto,
  ): Promise<{ token: string; wsUrl: string; telemetryToken: string }> {
    const room = await this.rooms.findBySlug(slug);
    if (!room) {
      throw new NotFoundException('Sala não encontrada');
    }

    await this.livekit.createRoom(room.slug, MAX_PARTICIPANTS);

    // Uma identity só, usada nos dois tokens: é ela que liga a telemetria à
    // presença do convidado na reunião.
    const identity = createGuestIdentity();
    const token = await this.livekit.issueAccessToken({
      identity,
      name: dto.name,
      room: room.slug,
    });
    const telemetryToken = await this.telemetryTokens.issue({
      sub: identity,
      name: dto.name,
      room: room.slug,
    });
    return { token, wsUrl: this.livekit.wsUrl, telemetryToken };
  }
}
