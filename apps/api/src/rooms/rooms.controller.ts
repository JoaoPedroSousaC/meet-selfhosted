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
import { identityDeConvidado, identityDeObservador } from '@meet/shared';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { JwtPayload } from '../auth/session';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { LivekitService } from '../livekit/livekit.service';
import { LogService } from '../painel/log.service';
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
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  // Pipe no parâmetro, não com @UsePipes no método: @UsePipes aplica o pipe a
  // TODOS os argumentos, e o @CurrentUser seria validado contra o schema do body.
  create(
    @CurrentUser() atual: JwtPayload,
    @Body(new ZodValidationPipe(createRoomSchema)) dados: CreateRoomDto,
  ): Promise<RoomView> {
    return this.rooms.create(atual.sub, dados.name);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  listMine(@CurrentUser() atual: JwtPayload): Promise<RoomView[]> {
    return this.rooms.listMine(atual.sub);
  }

  /**
   * Remove uma sala — só o criador ou um ADMIN. Arquiva (mantém o histórico) e
   * derruba a reunião em curso.
   */
  @Delete(':slug')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() atual: JwtPayload, @Param('slug') slug: string): Promise<void> {
    const sala = await this.rooms.findBySlug(slug);
    if (!sala) {
      throw new NotFoundException('Sala não encontrada');
    }
    const ehDono = sala.createdById === atual.sub;
    const ehAdmin = atual.role === 'ADMIN';
    if (!ehDono && !ehAdmin) {
      throw new ForbiddenException('Só o criador da sala ou um administrador pode removê-la');
    }
    await this.rooms.remove(slug);
  }

  @Post(':slug/token')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async token(
    @CurrentUser() atual: JwtPayload,
    @Param('slug') slug: string,
  ): Promise<{ token: string; wsUrl: string }> {
    const sala = await this.rooms.findBySlug(slug);
    if (!sala) {
      throw new NotFoundException('Sala não encontrada');
    }
    const user = await this.users.findSafeById(atual.sub);
    if (!user) {
      throw new UnauthorizedException('Sessão inválida');
    }

    // O SFU apaga a sala quando ela fica vazia ("departure timeout"), e
    // auto_create é false. Sem recriar aqui, quem abrisse um link de uma sala
    // que esvaziou receberia "requested room does not exist" e nunca entraria.
    // CreateRoom sobre sala existente é inofensivo.
    await this.livekit.createRoom(sala.slug, MAX_PARTICIPANTS);
    const token = await this.livekit.issueAccessToken({
      identity: user.id,
      name: user.name,
      room: sala.slug,
    });
    return { token, wsUrl: this.livekit.wsUrl };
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
    @CurrentUser() atual: JwtPayload,
    @Param('slug') slug: string,
  ): Promise<{ token: string; wsUrl: string }> {
    const sala = await this.rooms.findBySlug(slug);
    if (!sala) {
      throw new NotFoundException('Sala não encontrada');
    }
    const user = await this.users.findSafeById(atual.sub);
    if (!user) {
      throw new UnauthorizedException('Sessão inválida');
    }
    // Registra a observação antes de entregar o token: o rastro de quem
    // observou o quê existe mesmo que o admin nunca chegue a conectar.
    await this.log.registrarObservacao(sala.slug, user.id, user.name);

    const token = await this.livekit.issueWatchToken({
      identity: identityDeObservador(user.id),
      name: user.name,
      room: sala.slug,
    });
    return { token, wsUrl: this.livekit.wsUrl };
  }

  /**
   * Entrada sem conta: a pessoa só digita o nome. A identity recebe o prefixo
   * de convidado, e é nova a cada entrada — o LiveKit exige identity única por
   * sala, e reaproveitá-la expulsaria quem já estivesse dentro.
   *
   * O nome é auto-declarado, não autenticado. O painel de auditoria precisa
   * exibir isso; caso contrário o histórico afirma mais do que sabe.
   */
  @Post(':slug/guest-token')
  @HttpCode(HttpStatus.OK)
  async guestToken(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(guestTokenSchema)) dados: GuestTokenDto,
  ): Promise<{ token: string; wsUrl: string }> {
    const sala = await this.rooms.findBySlug(slug);
    if (!sala) {
      throw new NotFoundException('Sala não encontrada');
    }

    await this.livekit.createRoom(sala.slug, MAX_PARTICIPANTS);

    const token = await this.livekit.issueAccessToken({
      identity: identityDeConvidado(),
      name: dados.name,
      room: sala.slug,
    });
    return { token, wsUrl: this.livekit.wsUrl };
  }
}
