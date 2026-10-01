import type { LivekitService } from '../livekit/livekit.service';
import { PresenceService } from './presence.service';

const ROOM = 'abc-defg-hij';
const SID = 'RM_1';

const livekit = { listRooms: jest.fn(), listParticipants: jest.fn() };
let presence: PresenceService;

function inTheRoom(sid: string | null, ...identities: string[]): void {
  livekit.listRooms.mockResolvedValue(sid ? [{ name: ROOM, sid }] : []);
  livekit.listParticipants.mockResolvedValue(identities.map((identity) => ({ identity })));
}

beforeEach(() => {
  livekit.listRooms.mockReset();
  livekit.listParticipants.mockReset();
  presence = new PresenceService(livekit as unknown as LivekitService);
});

describe('PresenceService', () => {
  it('aceita quem está na sala, na mesma reunião', async () => {
    inTheRoom(SID, 'u-ana');
    await expect(presence.isPresent(ROOM, SID, 'u-ana', 0)).resolves.toBe(true);
    expect(livekit.listRooms).toHaveBeenCalledWith([ROOM]);
  });

  it('recusa quem tem token mas nunca entrou na sala', async () => {
    // O token de convidado sai sem sessão: sem esta checagem, gerar tokens em
    // série daria escrita ilimitada numa tabela que nunca é apagada.
    inTheRoom(SID, 'u-ana');
    await expect(presence.isPresent(ROOM, SID, 'guest:fantasma', 0)).resolves.toBe(false);
  });

  it('recusa um roomSid de outra reunião da mesma sala', async () => {
    inTheRoom('RM_outra', 'u-ana');
    await expect(presence.isPresent(ROOM, SID, 'u-ana', 0)).resolves.toBe(false);
  });

  it('recusa quando a sala não existe mais no SFU', async () => {
    inTheRoom(null);
    await expect(presence.isPresent(ROOM, SID, 'u-ana', 0)).resolves.toBe(false);
    expect(livekit.listParticipants).not.toHaveBeenCalled();
  });

  it('não consulta o SFU a cada lote de quem já está confirmado', async () => {
    inTheRoom(SID, 'u-ana');
    await presence.isPresent(ROOM, SID, 'u-ana', 0);
    await presence.isPresent(ROOM, SID, 'u-ana', 10_000);
    expect(livekit.listParticipants).toHaveBeenCalledTimes(1);
  });

  it('quem acabou de entrar não é barrado pela lista antiga', async () => {
    inTheRoom(SID, 'u-ana');
    await presence.isPresent(ROOM, SID, 'u-ana', 0);

    inTheRoom(SID, 'u-ana', 'u-bruno');
    await expect(presence.isPresent(ROOM, SID, 'u-bruno', 5_000)).resolves.toBe(true);
  });

  it('recusas seguidas não martelam o SFU', async () => {
    inTheRoom(SID, 'u-ana');
    await presence.isPresent(ROOM, SID, 'guest:x', 0);
    await presence.isPresent(ROOM, SID, 'guest:x', 1_000);
    expect(livekit.listParticipants).toHaveBeenCalledTimes(1);
    await presence.isPresent(ROOM, SID, 'guest:x', 2_500);
    expect(livekit.listParticipants).toHaveBeenCalledTimes(2);
  });

  it('aceita o último lote de quem acabou de sair', async () => {
    // O "saiu da reunião" vai num envio feito ao sair: quando chega, a pessoa
    // já não está mais na lista do SFU.
    inTheRoom(SID, 'u-ana');
    await presence.isPresent(ROOM, SID, 'u-ana', 0);

    inTheRoom(SID);
    await expect(presence.isPresent(ROOM, SID, 'u-ana', 60_000)).resolves.toBe(true);
    await expect(presence.isPresent(ROOM, SID, 'u-ana', 3 * 60_000)).resolves.toBe(false);
  });

  it('deixa a falha do SFU subir, para o navegador tentar de novo', async () => {
    livekit.listRooms.mockRejectedValue(new Error('SFU fora do ar'));
    await expect(presence.isPresent(ROOM, SID, 'guest:x', 0)).rejects.toThrow('SFU fora do ar');
  });
});
