import type { LivekitService } from '../livekit/livekit.service';
import type { PrismaService } from '../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

function build(titles: Array<{ slug: string; name: string }>) {
  const livekit = {
    listRooms: jest.fn().mockResolvedValue([
      { name: 'abc-defg-hij', sid: 'RM_1', creationTime: BigInt(1_790_000_000) },
      { name: 'zzz-yyyy-xxx', sid: 'RM_2', creationTime: BigInt(1_790_000_100) },
    ]),
    listParticipants: jest.fn().mockResolvedValue([]),
  };
  const prisma = { room: { findMany: jest.fn().mockResolvedValue(titles) } };
  const service = new DashboardService(
    livekit as unknown as LivekitService,
    prisma as unknown as PrismaService,
  );
  return { service, prisma };
}

describe('DashboardService.activeRooms', () => {
  it('traz o nome que deram à sala, buscado de uma vez pelos códigos', async () => {
    const { service, prisma } = build([{ slug: 'abc-defg-hij', name: 'Daily do time' }]);

    const rooms = await service.activeRooms();

    expect(rooms.map((r) => [r.name, r.title])).toEqual([
      ['abc-defg-hij', 'Daily do time'],
      // Sala criada direto no SFU, sem cadastro: fica só o código.
      ['zzz-yyyy-xxx', null],
    ]);
    expect(prisma.room.findMany).toHaveBeenCalledTimes(1);
  });
});
