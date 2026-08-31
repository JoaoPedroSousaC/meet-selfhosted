import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PainelModule } from '../painel/painel.module';
import { UsersModule } from '../users/users.module';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  imports: [AuthModule, UsersModule, PainelModule],
  controllers: [RoomsController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
