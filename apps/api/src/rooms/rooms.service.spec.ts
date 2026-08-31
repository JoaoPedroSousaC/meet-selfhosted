import { RoomsService, MAX_PARTICIPANTS } from './rooms.service';
import type { LivekitService } from '../livekit/livekit.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('RoomsService.create', () => {
  const createdRow = {
    id: 'r1',
    slug: 'abc-defg-hij',
    name: 'Daily',
    createdAt: new Date('2026-08-30T12:00:00Z'),
  };

  function build() {
    const prisma = {
      room: {
        create: jest.fn().mockResolvedValue(createdRow),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([createdRow]),
      },
    };
    const livekit = { createRoom: jest.fn().mockResolvedValue(undefined) };
    const service = new RoomsService(
      prisma as unknown as PrismaService,
      livekit as unknown as LivekitService,
    );
    return { service, prisma, livekit };
  }

  it('grava a sala com um slug válido e devolve a projeção', async () => {
    const { service, prisma } = build();
    const room = await service.create('u1', 'Daily');

    expect(room).toEqual(createdRow);
    const data = prisma.room.create.mock.calls[0]?.[0]?.data as Record<string, unknown>;
    expect(data['slug']).toMatch(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
    expect(data['createdById']).toBe('u1');
  });

  it('cria a sala no LiveKit com o teto de participantes', async () => {
    const { service, livekit } = build();
    await service.create('u1', 'Daily');

    // O slug vem do retorno do banco, não do valor gerado antes de gravar:
    // o registro persistido é a fonte de verdade.
    expect(livekit.createRoom).toHaveBeenCalledWith(createdRow.slug, MAX_PARTICIPANTS);
    expect(MAX_PARTICIPANTS).toBe(25);
  });

  it('cria no LiveKit somente depois de gravar no banco', async () => {
    const { service, prisma, livekit } = build();
    const order: string[] = [];
    prisma.room.create.mockImplementation(async () => {
      order.push('db');
      return createdRow;
    });
    livekit.createRoom.mockImplementation(async () => {
      order.push('livekit');
    });

    await service.create('u1', 'Daily');
    expect(order).toEqual(['db', 'livekit']);
  });
});
