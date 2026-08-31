import type { JSX, ReactNode } from 'react';
import { useLocalParticipant, useRoomContext } from '@livekit/components-react';
import { ScreenSharePresets } from 'livekit-client';
import { MenuApresentar, type PedidoDeApresentacao } from './MenuApresentar';
import { SeletorDeDispositivo } from './SeletorDeDispositivo';
import { SeletorDeLayout } from './SeletorDeLayout';
import type { Layout } from './layout';

type Props = {
  onSair: () => void;
  layout: Layout;
  onMudarLayout: (layout: Layout) => void;
  chatAberto: boolean;
  naoLidas: number;
  onAlternarChat: () => void;
  pessoasAberto: boolean;
  onAlternarPessoas: () => void;
};

type BotaoProps = {
  rotulo: string;
  ligado: boolean;
  onClick: () => void;
  children: ReactNode;
};

/**
 * Ligado é cinza, desligado é vermelho — a mesma convenção do Meet, e a que
 * permite ver de relance se o próprio microfone está aberto.
 */
function BotaoDeMidia({ rotulo, ligado, onClick, children }: BotaoProps): JSX.Element {
  return (
    <button
      type="button"
      aria-label={rotulo}
      aria-pressed={ligado}
      onClick={onClick}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
        ligado
          ? 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
          : 'bg-[#ea4335] text-white hover:bg-[#f28b82]'
      }`}
    >
      {children}
    </button>
  );
}

export function BarraDeControles({
  onSair,
  layout,
  onMudarLayout,
  chatAberto,
  naoLidas,
  onAlternarChat,
  pessoasAberto,
  onAlternarPessoas,
}: Props): JSX.Element {
  const { isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled, localParticipant } =
    useLocalParticipant();
  const room = useRoomContext();

  async function sair(): Promise<void> {
    await room.disconnect();
    onSair();
  }

  function apresentar({ superficie, comAudio }: PedidoDeApresentacao): void {
    void localParticipant.setScreenShareEnabled(true, {
      // displaySurface é uma dica: abre o diálogo do navegador já na aba certa,
      // mas a escolha final continua sendo de quem compartilha.
      video: { displaySurface: superficie },
      // Declarado em vez de herdado: o padrão do navegador é 1080, mas em
      // Safari não é, e depender de padrão que varia dá resultado diferente
      // por navegador sem aviso.
      resolution: ScreenSharePresets.h1080fps15.resolution,
      audio: comAudio,
      systemAudio: comAudio ? 'include' : 'exclude',
      // Tela e janela costumam mostrar texto: priorizar nitidez sobre fluidez.
      contentHint: superficie === 'browser' ? 'motion' : 'detail',
      // Tira a própria aba do seletor: compartilhá-la seria escolher o espelho
      // infinito de propósito. Compartilhar o monitor inteiro ainda inclui o
      // app — para esse caso, o palco mostra o aviso no lugar do vídeo.
      selfBrowserSurface: 'exclude',
    });
  }

  return (
    <div className="flex items-center justify-center gap-2 px-4 py-4">
      <div className="flex items-center gap-1 rounded-full bg-black/20 pr-1 pl-1">
        <BotaoDeMidia
          rotulo={isMicrophoneEnabled ? 'Desligar microfone' : 'Ligar microfone'}
          ligado={isMicrophoneEnabled}
          onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
        >
          {isMicrophoneEnabled ? <IconeMicrofone /> : <IconeMicrofoneCortado />}
        </BotaoDeMidia>
        <SeletorDeDispositivo kind="audioinput" rotulo="Trocar microfone" />
      </div>

      <div className="flex items-center gap-1 rounded-full bg-black/20 pr-1 pl-1">
        <BotaoDeMidia
          rotulo={isCameraEnabled ? 'Desligar câmera' : 'Ligar câmera'}
          ligado={isCameraEnabled}
          onClick={() => void localParticipant.setCameraEnabled(!isCameraEnabled)}
        >
          {isCameraEnabled ? <IconeCamera /> : <IconeCameraCortada />}
        </BotaoDeMidia>
        <SeletorDeDispositivo kind="videoinput" rotulo="Trocar câmera" />
      </div>

      <MenuApresentar
        compartilhando={isScreenShareEnabled}
        onApresentar={apresentar}
        onParar={() => void localParticipant.setScreenShareEnabled(false)}
      />

      <SeletorDeLayout layout={layout} onMudar={onMudarLayout} />

      <BotaoDePainel
        rotulo={pessoasAberto ? 'Fechar pessoas' : 'Abrir pessoas'}
        aberto={pessoasAberto}
        onClick={onAlternarPessoas}
      >
        <IconePessoas />
      </BotaoDePainel>

      <BotaoDePainel
        rotulo={
          naoLidas > 0 && !chatAberto
            ? `Abrir chat, ${naoLidas} ${naoLidas === 1 ? 'mensagem nova' : 'mensagens novas'}`
            : chatAberto
              ? 'Fechar chat'
              : 'Abrir chat'
        }
        aberto={chatAberto}
        onClick={onAlternarChat}
        contador={chatAberto ? 0 : naoLidas}
      >
        <IconeChat />
      </BotaoDePainel>

      <button
        type="button"
        aria-label="Sair da reunião"
        onClick={() => void sair()}
        className="ml-2 flex h-12 w-16 items-center justify-center rounded-full bg-[#ea4335] text-white transition hover:bg-[#f28b82] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
      >
        <IconeDesligar />
      </button>
    </div>
  );
}

function BotaoDePainel({
  rotulo,
  aberto,
  onClick,
  children,
  contador = 0,
}: {
  rotulo: string;
  aberto: boolean;
  onClick: () => void;
  children: ReactNode;
  contador?: number;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={rotulo}
      aria-pressed={aberto}
      onClick={onClick}
      className={`relative flex h-12 w-12 items-center justify-center rounded-full transition focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
        aberto
          ? 'bg-[#8ab4f8] text-[#202124] hover:bg-[#aecbfa]'
          : 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
      }`}
    >
      {children}
      {contador > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ea4335] px-1 text-xs font-medium text-white"
        >
          {contador > 9 ? '9+' : contador}
        </span>
      )}
    </button>
  );
}

function IconePessoas(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M16 11c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 3-1.34 3-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"
        fill="currentColor"
      />
    </svg>
  );
}

function IconeMicrofone(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V21h2v-3.08A7 7 0 0019 11h-2z"
        fill="currentColor"
      />
    </svg>
  );
}

function IconeMicrofoneCortado(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M15 11V5a3 3 0 00-5.9-.7L15 10.2V11zM4.3 3L3 4.3l6 6V11a3 3 0 004.6 2.5l1.4 1.4A5 5 0 017 11H5a7 7 0 006 6.9V21h2v-3.1a7 7 0 003-1.2l3.7 3.6 1.3-1.3L4.3 3z"
        fill="currentColor"
      />
    </svg>
  );
}

function IconeCamera(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z" fill="currentColor" />
    </svg>
  );
}

function IconeCameraCortada(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M4.3 3L3 4.3 4.7 6H4a1 1 0 00-1 1v10a1 1 0 001 1h12c.2 0 .4 0 .6-.1l3.1 3.1 1.3-1.3L4.3 3zM17 10.5V7a1 1 0 00-1-1h-5.2l10.2 10.2v-9.7l-4 4z"
        fill="currentColor"
      />
    </svg>
  );
}

function IconeChat(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path d="M20 2H4a2 2 0 00-2 2v18l4-4h14a2 2 0 002-2V4a2 2 0 00-2-2z" fill="currentColor" />
    </svg>
  );
}

function IconeDesligar(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85a.98.98 0 01-.7.28c-.28 0-.53-.11-.71-.29L.29 13.08a.98.98 0 01-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48a.98.98 0 01-.71.29c-.27 0-.52-.11-.7-.28a11.27 11.27 0 00-2.67-1.85.996.996 0 01-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"
        fill="currentColor"
      />
    </svg>
  );
}
