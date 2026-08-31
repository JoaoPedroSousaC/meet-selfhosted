import { LogService } from './log.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('LogService.registrarObservacao', () => {
  it('grava um evento observer_watch com o admin e a sala', async () => {
    const create = jest.fn().mockResolvedValue({});
    const prisma = { roomEvent: { create } } as unknown as PrismaService;
    const service = new LogService(prisma);

    await service.registrarObservacao('abc-defg-hij', 'u-admin', 'Fiscal');

    const dados = create.mock.calls[0]?.[0]?.data as Record<string, unknown>;
    expect(dados['type']).toBe('observer_watch');
    expect(dados['roomName']).toBe('abc-defg-hij');
    // A identity carrega o prefixo — é o que amarra o registro ao admin.
    expect(dados['identity']).toBe('observer:u-admin');
    const payload = dados['payload'] as { adminUserId: string; adminName: string };
    expect(payload.adminUserId).toBe('u-admin');
    expect(payload.adminName).toBe('Fiscal');
  });

  it('gera um eventId único a cada observação', async () => {
    const create = jest.fn().mockResolvedValue({});
    const prisma = { roomEvent: { create } } as unknown as PrismaService;
    const service = new LogService(prisma);

    await service.registrarObservacao('sala', 'u1', 'A');
    await service.registrarObservacao('sala', 'u1', 'A');

    const id1 = (create.mock.calls[0]?.[0]?.data as { eventId: string }).eventId;
    const id2 = (create.mock.calls[1]?.[0]?.data as { eventId: string }).eventId;
    expect(id1).not.toBe(id2);
  });
});
