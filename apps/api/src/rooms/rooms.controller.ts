import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { JwtPayload } from '../auth/session';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { LivekitService } from '../livekit/livekit.service';
import { UsersService } from '../users/users.service';
import { createRoomSchema, type CreateRoomDto } from './dto/create-room.dto';
import { MAX_PARTICIPANTS, RoomsService, type RoomView } from './rooms.service';

@Controller('rooms')
@UseGuards(JwtAuthGuard)
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly users: UsersService,
    private readonly livekit: LivekitService,
  ) {}

  @Post()
  // Pipe no parâmetro, não com @UsePipes no método: @UsePipes aplica o pipe a
  // TODOS os argumentos, e o @CurrentUser seria validado contra o schema do body.
  create(
    @CurrentUser() atual: JwtPayload,
    @Body(new ZodValidationPipe(createRoomSchema)) dados: CreateRoomDto,
  ): Promise<RoomView> {
    return this.rooms.create(atual.sub, dados.name);
  }

  @Get()
  listMine(@CurrentUser() atual: JwtPayload): Promise<RoomView[]> {
    return this.rooms.listMine(atual.sub);
  }

  @Post(':slug/token')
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
}
