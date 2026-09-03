import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { useLocalParticipant, useRoomContext } from '@livekit/components-react';
import { PresentMenu, type PresentRequest } from './PresentMenu';
import { screenShareResolution } from './mediaOptions';
import { DeviceSelector } from './DeviceSelector';
import { LayoutSelector } from './LayoutSelector';
import type { Layout } from './layout';

/** Quanto a linha de áudio espera, com o mouse longe, antes de se recolher. */
const AUDIO_ROW_CLOSE_MS = 2000;

type Props = {
  onLeave: () => void;
  layout: Layout;
  onLayoutChange: (layout: Layout) => void;
  chatOpen: boolean;
  unread: number;
  onToggleChat: () => void;
  peopleOpen: boolean;
  onTogglePeople: () => void;
};

type MediaButtonProps = {
  label: string;
  on: boolean;
  onClick: () => void;
  children: ReactNode;
};

/**
 * Ligado é cinza, desligado é vermelho — a mesma convenção do Meet, e a que
 * permite ver de relance se o próprio microfone está aberto.
 */
function MediaButton({ label, on, onClick, children }: MediaButtonProps): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={`flex h-10 w-10 items-center sm:h-12 sm:w-12 justify-center rounded-full transition focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
        on
          ? 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
          : 'bg-[#ea4335] text-white hover:bg-[#f28b82]'
      }`}
    >
      {children}
    </button>
  );
}

export function ControlBar({
  onLeave,
  layout,
  onLayoutChange,
  chatOpen,
  unread,
  onToggleChat,
  peopleOpen,
  onTogglePeople,
}: Props): JSX.Element {
  const { isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled, localParticipant } =
    useLocalParticipant();
  const room = useRoomContext();
  // A linha de áudio nasce fechada, como no Meet: quem entra na reunião quer os
  // botões, e a escolha de aparelho é assunto de quem foi procurar a setinha.
  const [audioOpen, setAudioOpen] = useState(false);
  const audioRow = useRef<HTMLDivElement>(null);
  const audioToggle = useRef<HTMLButtonElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cancelClose(): void {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
  }

  // Some sozinha depois que o mouse sai: ela cobre o vídeo, e quem já escolheu
  // o aparelho não deveria precisar de um segundo clique para recuperar a
  // imagem. Voltar com o mouse antes do prazo cancela o fechamento.
  function scheduleClose(): void {
    cancelClose();
    closing.current = setTimeout(() => setAudioOpen(false), AUDIO_ROW_CLOSE_MS);
  }

  useEffect(() => {
    if (!audioOpen) return;

    function onPointerDown(e: MouseEvent): void {
      const target = e.target as Node;
      // A própria setinha não conta como "fora": ela já alterna no clique, e
      // fechar aqui faria o clique reabrir a linha em seguida.
      if (audioRow.current?.contains(target) || audioToggle.current?.contains(target)) return;
      setAudioOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      cancelClose();
    };
  }, [audioOpen]);

  async function leave(): Promise<void> {
    await room.disconnect();
    onLeave();
  }

  function present({ surface, withAudio }: PresentRequest): void {
    void localParticipant.setScreenShareEnabled(true, {
      // displaySurface é uma dica: abre o diálogo do navegador já na aba certa,
      // mas a escolha final continua sendo de quem compartilha.
      video: { displaySurface: surface },
      // Declarado em vez de herdado: o padrão do navegador é 1080 — e 1080
      // fixo reamostra a imagem de quem tem monitor maior. Aqui vai a
      // resolução real da tela do apresentador.
      resolution: screenShareResolution(),
      audio: withAudio,
      systemAudio: withAudio ? 'include' : 'exclude',
      contentHint: surface === 'browser' ? 'motion' : 'detail',
      // Tira a própria aba do seletor: compartilhá-la seria escolher o espelho
      // infinito de propósito. Compartilhar o monitor inteiro ainda inclui o
      // app — para esse caso, o palco mostra o aviso no lugar do vídeo.
      selfBrowserSurface: 'exclude',
    });
  }

  // Um container envolvendo todos os botões, como no Meet: a barra vira uma
  // superfície só, e não botões soltos sobre o vídeo.
  //
  // Botões e gaps menores no celular: com 48px cada e nove deles a barra
  // estourava a largura da tela, e o de sair ficava fora dela. Somados dão
  // ~340px, e o rodapé é quem dá a margem lateral no celular — somar padding
  // aqui também custava os 4px que jogavam a barra para duas linhas num
  // telefone de 360. `flex-wrap` é a rede para os menores,
  // onde a barra vira duas linhas em vez de perder botão para fora da tela —
  // daí o arredondamento menor no celular, que acompanha duas linhas sem
  // virar cápsula torta.
  return (
    <div className="flex justify-center py-3 sm:px-4 sm:py-4">
      <div className="relative flex flex-col items-stretch rounded-3xl bg-[#28292c] px-2 py-2 shadow-lg sm:px-3">
        {/* Microfone e saída de som lado a lado, cada um ocupando a largura da
            barra, como no Meet. Só a partir do sm: no celular a setinha que
            abre esta linha não existe, e lá o roteamento de áudio é do sistema. */}
        {audioOpen && (
          // Flutua acima da barra em vez de crescer dentro dela: os botões não
          // podem dançar para baixo quando a linha abre — a mão já está indo
          // no lugar onde o botão estava.
          <div
            id="linha-de-audio"
            ref={audioRow}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
            className="absolute inset-x-0 bottom-full mb-2 hidden gap-2 rounded-3xl bg-[#28292c] px-2 py-2 shadow-lg sm:flex sm:px-3"
          >
            <DeviceSelector kind="audioinput" label="Trocar microfone" variant="pill" />
            <DeviceSelector kind="audiooutput" label="Trocar alto-falante" variant="pill" />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2">
          <div className="flex items-center gap-1">
            <MediaButton
              label={isMicrophoneEnabled ? 'Desligar microfone' : 'Ligar microfone'}
              on={isMicrophoneEnabled}
              onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
            >
              {isMicrophoneEnabled ? <MicIcon /> : <MicOffIcon />}
            </MediaButton>
            {/* A setinha do microfone abre a linha de áudio em vez de uma lista
              própria: é de lá que saem entrada e saída, sem duplicar menu. */}
            <button
              type="button"
              ref={audioToggle}
              aria-label="Opções de áudio"
              aria-expanded={audioOpen}
              aria-controls="linha-de-audio"
              onClick={() => setAudioOpen((a) => !a)}
              className="hidden h-6 w-6 items-center justify-center rounded-full text-[#e8eaed] transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none sm:flex"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path d={audioOpen ? 'M7 14l5-5 5 5z' : 'M7 10l5 5 5-5z'} fill="currentColor" />
              </svg>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <MediaButton
              label={isCameraEnabled ? 'Desligar câmera' : 'Ligar câmera'}
              on={isCameraEnabled}
              onClick={() => void localParticipant.setCameraEnabled(!isCameraEnabled)}
            >
              {isCameraEnabled ? <CameraIcon /> : <CameraOffIcon />}
            </MediaButton>
            <DeviceSelector kind="videoinput" label="Trocar câmera" />
          </div>

          <PresentMenu
            sharing={isScreenShareEnabled}
            onPresent={present}
            onStop={() => void localParticipant.setScreenShareEnabled(false)}
          />

          <LayoutSelector layout={layout} onChange={onLayoutChange} />

          <PanelButton
            label={peopleOpen ? 'Fechar pessoas' : 'Abrir pessoas'}
            open={peopleOpen}
            onClick={onTogglePeople}
          >
            <PeopleIcon />
          </PanelButton>

          <PanelButton
            label={
              unread > 0 && !chatOpen
                ? `Abrir chat, ${unread} ${unread === 1 ? 'mensagem nova' : 'mensagens novas'}`
                : chatOpen
                  ? 'Fechar chat'
                  : 'Abrir chat'
            }
            open={chatOpen}
            onClick={onToggleChat}
            count={chatOpen ? 0 : unread}
          >
            <ChatIcon />
          </PanelButton>

          <button
            type="button"
            aria-label="Sair da reunião"
            onClick={() => void leave()}
            className="ml-1 flex h-10 w-12 items-center justify-center rounded-full bg-[#ea4335] sm:ml-2 sm:h-12 sm:w-16 text-white transition hover:bg-[#f28b82] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <HangUpIcon />
          </button>
        </div>
      </div>
    </div>
  );
}

function PanelButton({
  label,
  open,
  onClick,
  children,
  count = 0,
}: {
  label: string;
  open: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={open}
      onClick={onClick}
      className={`relative flex h-10 w-10 items-center sm:h-12 sm:w-12 justify-center rounded-full transition focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
        open
          ? 'bg-[#8ab4f8] text-[#202124] hover:bg-[#aecbfa]'
          : 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
      }`}
    >
      {children}
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ea4335] px-1 text-xs font-medium text-white"
        >
          {count > 9 ? '9+' : count}
        </span>
      )}
    </button>
  );
}

function PeopleIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M16 11c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 3-1.34 3-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"
        fill="currentColor"
      />
    </svg>
  );
}

function MicIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V21h2v-3.08A7 7 0 0019 11h-2z"
        fill="currentColor"
      />
    </svg>
  );
}

function MicOffIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M15 11V5a3 3 0 00-5.9-.7L15 10.2V11zM4.3 3L3 4.3l6 6V11a3 3 0 004.6 2.5l1.4 1.4A5 5 0 017 11H5a7 7 0 006 6.9V21h2v-3.1a7 7 0 003-1.2l3.7 3.6 1.3-1.3L4.3 3z"
        fill="currentColor"
      />
    </svg>
  );
}

function CameraIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z"
        fill="currentColor"
      />
    </svg>
  );
}

function CameraOffIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M4.3 3L3 4.3 4.7 6H4a1 1 0 00-1 1v10a1 1 0 001 1h12c.2 0 .4 0 .6-.1l3.1 3.1 1.3-1.3L4.3 3zM17 10.5V7a1 1 0 00-1-1h-5.2l10.2 10.2v-9.7l-4 4z"
        fill="currentColor"
      />
    </svg>
  );
}

function ChatIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path d="M20 2H4a2 2 0 00-2 2v18l4-4h14a2 2 0 002-2V4a2 2 0 00-2-2z" fill="currentColor" />
    </svg>
  );
}

function HangUpIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85a.98.98 0 01-.7.28c-.28 0-.53-.11-.71-.29L.29 13.08a.98.98 0 01-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48a.98.98 0 01-.71.29c-.27 0-.52-.11-.7-.28a11.27 11.27 0 00-2.67-1.85.996.996 0 01-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"
        fill="currentColor"
      />
    </svg>
  );
}
