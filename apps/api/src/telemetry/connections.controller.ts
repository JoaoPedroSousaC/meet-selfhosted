import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  ConnectionsService,
  type ConnectionDetail,
  type LiveConnectionRoom,
} from './connections.service';
import { MeetingService, type MeetingView } from './meeting.service';

/** Somente leitura, e somente ADMIN — como o resto do painel. */
@Controller('admin/connections')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ConnectionsController {
  constructor(
    private readonly connections: ConnectionsService,
    private readonly meetings: MeetingService,
  ) {}

  @Get()
  live(): Promise<LiveConnectionRoom[]> {
    return this.connections.live();
  }

  /** A reunião inteira: todas as pessoas no mesmo eixo, e as quedas coletivas. */
  @Get(':roomSid')
  meeting(@Param('roomSid') roomSid: string): Promise<MeetingView> {
    return this.meetings.meeting(roomSid);
  }

  @Get(':roomSid/:identity')
  detail(
    @Param('roomSid') roomSid: string,
    @Param('identity') identity: string,
  ): Promise<ConnectionDetail> {
    return this.connections.detail(roomSid, identity);
  }
}
