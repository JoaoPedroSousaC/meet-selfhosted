import type { JSX, ReactNode } from 'react';
import {
  useDataChannel,
  useLocalParticipant,
  useRoomContext,
} from '@livekit/components-react';
import { ATRIBUTO_MAO, TOPICO_REACOES, codificarReacao, maoEstaLevantada } from './reacoes';

type BotaoProps = {
  rotulo: string;
  ativo: boolean;
  onClick: () => void;
  children: ReactNode;
  destrutivo?: boolean;
};

function Botao({ rotulo, ativo, onClick, children, destrutivo }: BotaoProps): JSX.Element {
  const cor = destrutivo
    ? 'bg-red-600 hover:bg-red-500 text-white'
    : ativo
      ? 'bg-slate-700 hover:bg-slate-600 text-white'
      : 'bg-red-600/90 hover:bg-red-500 text-white';
  return (
    <button
      type="button"
      aria-label={rotulo}
      aria-pressed={destrutivo ? undefined : ativo}
      onClick={onClick}
      className={`rounded-full px-4 py-2 text-sm font-medium transition ${cor}`}
    >
      {children}
    </button>
  );
}

type Props = {
  onSair: () => void;
  chatAberto: boolean;
  onAlternarChat: () => void;
};

export function BarraDeControles({ onSair, chatAberto, onAlternarChat }: Props): JSX.Element {
  const { isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled, localParticipant } =
    useLocalParticipant();
  const room = useRoomContext();
  const { send: enviarReacao } = useDataChannel(TOPICO_REACOES);
  const maoLevantada = maoEstaLevantada(localParticipant.attributes);

  async function sair(): Promise<void> {
    await room.disconnect();
    onSair();
  }

  return (
    <div className="flex items-center justify-center gap-3 border-t border-slate-800 bg-slate-900 p-3">
      <Botao
        rotulo={isMicrophoneEnabled ? 'Desligar microfone' : 'Ligar microfone'}
        ativo={isMicrophoneEnabled}
        onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
      >
        {isMicrophoneEnabled ? 'Microfone' : 'Mudo'}
      </Botao>
      <Botao
        rotulo={isCameraEnabled ? 'Desligar câmera' : 'Ligar câmera'}
        ativo={isCameraEnabled}
        onClick={() => void localParticipant.setCameraEnabled(!isCameraEnabled)}
      >
        {isCameraEnabled ? 'Câmera' : 'Sem vídeo'}
      </Botao>
      <Botao
        rotulo={isScreenShareEnabled ? 'Parar de compartilhar' : 'Compartilhar tela'}
        ativo={isScreenShareEnabled}
        onClick={() => void localParticipant.setScreenShareEnabled(!isScreenShareEnabled)}
      >
        Tela
      </Botao>
      <Botao
        rotulo={maoLevantada ? 'Baixar a mão' : 'Levantar a mão'}
        ativo={maoLevantada}
        onClick={() =>
          void localParticipant.setAttributes({ [ATRIBUTO_MAO]: maoLevantada ? '' : '1' })
        }
      >
        ✋
      </Botao>
      {['👍', '👏'].map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={`Reagir com ${emoji}`}
          onClick={() => enviarReacao(codificarReacao(emoji), { reliable: false })}
          className="rounded-full bg-slate-700 px-3 py-2 text-sm transition hover:bg-slate-600"
        >
          {emoji}
        </button>
      ))}
      <Botao
        rotulo={chatAberto ? 'Fechar chat' : 'Abrir chat'}
        ativo={chatAberto}
        onClick={onAlternarChat}
      >
        Chat
      </Botao>
      <Botao rotulo="Sair da reunião" ativo={false} destrutivo onClick={() => void sair()}>
        Sair
      </Botao>
    </div>
  );
}
