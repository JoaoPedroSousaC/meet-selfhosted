import { useEffect, useRef } from 'react';
import { ConnectionState, RoomEvent } from 'livekit-client';
import { useRoomContext } from '@livekit/components-react';
import { playJoinSound, playLeaveSound } from './sounds';

/**
 * Avisa por som quem entrou e quem saiu — inclusive você.
 *
 * A própria entrada toca uma vez, como confirmação de que a conexão foi de
 * fato estabelecida. Já os eventos de participante são de mudança, não de
 * estado: chegar numa sala que já tem dez pessoas não dispara dez sons, só o
 * que acontecer depois de você conectar.
 */
export function useParticipantSounds(): void {
  const room = useRoomContext();
  const announcedOwnJoin = useRef(false);

  useEffect(() => {
    const announceOwnJoin = (): void => {
      if (announcedOwnJoin.current) return;
      announcedOwnJoin.current = true;
      playJoinSound();
    };
    const onJoin = (): void => playJoinSound();
    const onLeave = (): void => playLeaveSound();

    room.on(RoomEvent.Connected, announceOwnJoin);
    room.on(RoomEvent.ParticipantConnected, onJoin);
    room.on(RoomEvent.ParticipantDisconnected, onLeave);

    // A conexão pode ficar pronta antes deste componente montar; nesse caso o
    // evento Connected já passou e ninguém o ouviria.
    if (room.state === ConnectionState.Connected) {
      announceOwnJoin();
    }

    return () => {
      room.off(RoomEvent.Connected, announceOwnJoin);
      room.off(RoomEvent.ParticipantConnected, onJoin);
      room.off(RoomEvent.ParticipantDisconnected, onLeave);
    };
  }, [room]);
}
