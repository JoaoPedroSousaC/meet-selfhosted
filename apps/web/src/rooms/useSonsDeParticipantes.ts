import { useEffect, useRef } from 'react';
import { ConnectionState, RoomEvent } from 'livekit-client';
import { useRoomContext } from '@livekit/components-react';
import { tocarEntrada, tocarSaida } from './sons';

/**
 * Avisa por som quem entrou e quem saiu — inclusive você.
 *
 * A própria entrada toca uma vez, como confirmação de que a conexão foi de
 * fato estabelecida. Já os eventos de participante são de mudança, não de
 * estado: chegar numa sala que já tem dez pessoas não dispara dez sons, só o
 * que acontecer depois de você conectar.
 */
export function useSonsDeParticipantes(): void {
  const sala = useRoomContext();
  const jaAnunciouEntrada = useRef(false);

  useEffect(() => {
    const anunciarPropriaEntrada = (): void => {
      if (jaAnunciouEntrada.current) return;
      jaAnunciouEntrada.current = true;
      tocarEntrada();
    };
    const aoEntrar = (): void => tocarEntrada();
    const aoSair = (): void => tocarSaida();

    sala.on(RoomEvent.Connected, anunciarPropriaEntrada);
    sala.on(RoomEvent.ParticipantConnected, aoEntrar);
    sala.on(RoomEvent.ParticipantDisconnected, aoSair);

    // A conexão pode ficar pronta antes deste componente montar; nesse caso o
    // evento Connected já passou e ninguém o ouviria.
    if (sala.state === ConnectionState.Connected) {
      anunciarPropriaEntrada();
    }

    return () => {
      sala.off(RoomEvent.Connected, anunciarPropriaEntrada);
      sala.off(RoomEvent.ParticipantConnected, aoEntrar);
      sala.off(RoomEvent.ParticipantDisconnected, aoSair);
    };
  }, [sala]);
}
