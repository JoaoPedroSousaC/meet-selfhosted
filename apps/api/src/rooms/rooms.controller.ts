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
import { RoomsService, type RoomView } from './rooms.service';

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
    const token = await this.livekit.issueAccessToken({
      identity: user.id,
      name: user.name,
      room: sala.slug,
    });
    return { token, wsUrl: this.livekit.wsUrl };
  }
}
