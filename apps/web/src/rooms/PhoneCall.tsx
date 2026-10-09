import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import {
  CameraToggle,
  chatLabel,
  FOCUS_RING,
  LeaveButton,
  MicToggle,
  UnreadBadge,
  type CallControlsProps,
} from './CallButtons';
import { useCameraFacing, type Facing } from './cameraFacing';
import { useClock } from './Clock';
import { ChatIcon, FlipCameraIcon, MoreIcon, SpeakerIcon } from './icons';
import { OptionsSheet } from './OptionsSheet';

/** Quanto o aviso da câmera fica na tela. */
const TOAST_MS = 2200;

type Props = CallControlsProps & {
  /** Abre a lista de pessoas — o painel de opções é quem leva até ela. */
  onOpenPeople: () => void;
  /** A grade de vídeo e os painéis, entre o topo e a barra. */
  children: ReactNode;
};

const TOP_BUTTON = `flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#e8eaed] transition active:bg-[#3c4043] disabled:text-[#5f6368] ${FOCUS_RING}`;

const ROUND = `relative flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full transition ${FOCUS_RING}`;

/**
 * A chamada no celular. A barra de baixo fica com o que se usa a toda hora —
 * microfone, câmera, mensagens — e o resto mora no painel de opções. Cinco
 * botões de 52px cabem num telefone de 360px com folga; os nove de antes não
 * cabiam, e para caber a barra escondia justamente a troca de aparelho.
 */
export function PhoneCall({
  children,
  roomName,
  onLeave,
  layout,
  onLayoutChange,
  chatOpen,
  unread,
  onToggleChat,
  peopleCount,
  onOpenPeople,
}: Props): JSX.Element {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const camera = useCameraFacing();
  const clock = useClock();

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  function announce(text: string): void {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }

  // A câmera de trás não mostra a própria pessoa, e o tile dela muda de
  // repente para outra coisa: o aviso confirma que foi a troca, e não defeito.
  async function switchCamera(next: Facing): Promise<void> {
    try {
      const actual = await camera.switchTo(next);
      announce(actual === 'environment' ? 'Usando a câmera traseira' : 'Usando a câmera frontal');
    } catch {
      announce('Não foi possível trocar de câmera');
    }
  }

  const flipTo: Facing = camera.facing === 'user' ? 'environment' : 'user';

  return (
    <>
      <div className="box-content flex h-[60px] shrink-0 items-center gap-1 pt-[env(safe-area-inset-top)] pr-1.5 pl-4">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-medium text-[#e8eaed]">{roomName}</span>
          <span className="text-xs text-[#9aa0a6]">
            {`${peopleCount} ${peopleCount === 1 ? 'pessoa' : 'pessoas'} · ${clock}`}
          </span>
        </div>

        <button
          type="button"
          aria-label="Escolher microfone e saída de som"
          aria-haspopup="dialog"
          aria-expanded={optionsOpen}
          onClick={() => setOptionsOpen(true)}
          className={TOP_BUTTON}
        >
          <SpeakerIcon className="h-[22px] w-[22px]" />
        </button>

        {/* Só onde há frente e trás para escolher. Com a câmera desligada o
            botão fica desabilitado, e não some: a faixa do topo não pula
            quando a câmera liga e desliga, e o botão continua onde o polegar
            aprendeu a procurá-lo. Desligada não há track para reiniciar. */}
        {camera.canFlip && (
          <button
            type="button"
            aria-label={
              flipTo === 'environment' ? 'Usar a câmera traseira' : 'Usar a câmera frontal'
            }
            disabled={!camera.cameraOn}
            onClick={() => void switchCamera(flipTo)}
            className={TOP_BUTTON}
          >
            <FlipCameraIcon className="h-[22px] w-[22px]" />
          </button>
        )}
      </div>

      {children}

      <footer className="shrink-0">
        {/* gap menor nos telefones de 320px: com 12px a barra passaria da
            largura da tela por 4px. */}
        <div className="flex h-[calc(88px+env(safe-area-inset-bottom))] items-start justify-center gap-2 pt-4 min-[360px]:gap-3">
          <MicToggle className="h-[52px] w-[52px]" iconClassName="h-6 w-6" />
          <CameraToggle className="h-[52px] w-[52px]" iconClassName="h-6 w-6" />
          <button
            type="button"
            aria-label={chatLabel(chatOpen, unread)}
            aria-pressed={chatOpen}
            onClick={onToggleChat}
            className={`${ROUND} ${
              chatOpen ? 'bg-[#8ab4f8] text-[#202124]' : 'bg-[#3c4043] text-[#e8eaed]'
            }`}
          >
            <ChatIcon className="h-[22px] w-[22px]" />
            <UnreadBadge count={chatOpen ? 0 : unread} className="top-0 right-0" />
          </button>
          <button
            type="button"
            aria-label="Mais opções: aparelhos, layout e pessoas"
            aria-haspopup="dialog"
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen(true)}
            className={`${ROUND} ${
              optionsOpen ? 'bg-[#8ab4f8] text-[#202124]' : 'bg-[#3c4043] text-[#e8eaed]'
            }`}
          >
            <MoreIcon className="h-6 w-6" />
          </button>
          <LeaveButton
            onLeave={onLeave}
            className="h-[52px] w-[68px]"
            iconClassName="h-[26px] w-[26px]"
          />
        </div>
      </footer>

      {optionsOpen && (
        <OptionsSheet
          onClose={() => setOptionsOpen(false)}
          layout={layout}
          onLayoutChange={onLayoutChange}
          peopleCount={peopleCount}
          onOpenPeople={onOpenPeople}
          camera={camera}
          onSwitchCamera={(side) => void switchCamera(side)}
        />
      )}

      {/* A região existe desde o começo, vazia: leitores de tela só anunciam
          mudanças numa região que já estava na página. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[120px] z-30 flex justify-center px-4"
      >
        {toast && (
          <span className="rounded-full bg-[#e8eaed] px-4 py-2.5 text-[13.5px] text-[#202124] shadow-[0_6px_18px_rgba(0,0,0,0.4)]">
            {toast}
          </span>
        )}
      </div>
    </>
  );
}
