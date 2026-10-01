import { useEffect } from 'react';
import { ConnectionState } from 'livekit-client';
import { useRoomContext } from '@livekit/components-react';
import { sendTelemetry } from './api';
import { startCollector } from './collector';
import { TelemetryQueue } from './queue';

/**
 * Liga a telemetria à sala: coletor → fila → API. Vive enquanto a pessoa está
 * na reunião.
 *
 * Sem token não faz nada — é o caso do admin em observação silenciosa, que
 * não é participante e não deve aparecer na tela de conexões.
 */
export function useTelemetry(token: string | undefined, joinStartedAt: number | null): void {
  const room = useRoomContext();

  useEffect(() => {
    if (!token) return;

    // Guardados à parte: depois de desconectar, a sala já não sabe os próprios
    // ids, e é justamente aí que o último lote (com a saída) precisa ir.
    const ids = { roomSid: '', participantSid: '' };
    const refreshIds = async (): Promise<void> => {
      if (room.state !== ConnectionState.Connected) return;
      ids.participantSid = room.localParticipant.sid || ids.participantSid;
      try {
        ids.roomSid = (await room.getSid()) || ids.roomSid;
      } catch {
        // Fica com o que já tinha.
      }
    };

    const queue = new TelemetryQueue(async (items, { keepalive }) => {
      // Com a página fechando não dá tempo de esperar nada: vai com os ids em mãos.
      if (!keepalive) await refreshIds();
      if (!ids.roomSid || !ids.participantSid) return 'retry';
      return sendTelemetry(
        token,
        { sentAt: new Date().toISOString(), ...ids, ...items },
        keepalive,
      );
    });

    void refreshIds();
    // O coletor chama queue.tick() a cada amostra: não há relógio aqui.
    const stop = startCollector(room, queue, { joinStartedAt });

    const onPageHide = (): void => {
      void queue.flush({ keepalive: true });
    };
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.removeEventListener('pagehide', onPageHide);
      stop();
      void queue.flush({ keepalive: true });
    };
  }, [room, token, joinStartedAt]);
}
