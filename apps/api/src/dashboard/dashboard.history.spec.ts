import { PrismaClient } from '@prisma/client';
import type { LivekitService } from '../livekit/livekit.service';
import type { PrismaService } from '../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

const prisma = new PrismaClient();
const service = new DashboardService({} as LivekitService, prisma as unknown as PrismaService);

const SID = `RM_historico_${Date.now()}`;

afterAll(async () => {
  await prisma.meetingSession.deleteMany({ where: { roomSid: SID } });
  await prisma.$disconnect();
});

describe('DashboardService.history', () => {
  it('inclui o roomSid, que é o que liga a reunião ao detalhe de conexão', async () => {
    const session = await prisma.meetingSession.create({
      // No futuro distante: garante que entra nas 50 mais recentes.
      data: { roomSid: SID, roomName: 'abc-defg-hij', startedAt: new Date('2099-01-01T00:00:00Z') },
    });

    const history = await service.history();

    expect(history.find((m) => m.id === session.id)?.roomSid).toBe(SID);
  });
});
