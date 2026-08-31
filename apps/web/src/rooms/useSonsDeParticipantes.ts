import { useEffect } from 'react';
import { RoomEvent } from 'livekit-client';
import { useRoomContext } from '@livekit/components-react';
import { tocarEntrada, tocarSaida } from './sons';

/**
 * Avisa por som quem entrou e quem saiu.
 *
 * Os eventos do LiveKit são de mudança, não de estado: entrar numa sala que já
 * tem dez pessoas não dispara dez sons — só o que acontece depois de você já
 * estar conectado. E a sua própria entrada também não toca, porque o evento é
 * sobre os outros.
 */
export function useSonsDeParticipantes(): void {
  const sala = useRoomContext();

  useEffect(() => {
    const aoEntrar = (): void => tocarEntrada();
    const aoSair = (): void => tocarSaida();

    sala.on(RoomEvent.ParticipantConnected, aoEntrar);
    sala.on(RoomEvent.ParticipantDisconnected, aoSair);

    return () => {
      sala.off(RoomEvent.ParticipantConnected, aoEntrar);
      sala.off(RoomEvent.ParticipantDisconnected, aoSair);
    };
  }, [sala]);
}
