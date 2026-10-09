import { useEffect, useId, useRef, useState, type JSX, type ReactNode } from 'react';
import { useLocalParticipant } from '@livekit/components-react';
import {
  CameraToggle,
  chatLabel,
  FOCUS_RING,
  LeaveButton,
  MicToggle,
  peopleLabel,
  UnreadBadge,
  type CallControlsProps,
} from './CallButtons';
import { Clock } from './Clock';
import { DeviceOptions, MicSection, OutputSection } from './DeviceSelector';
import { CameraIcon, ChatIcon, ChevronUpIcon, PeopleIcon } from './icons';
import { MoreMenu } from './MoreMenu';
import { SectionHeading } from './OptionRow';
import { PresentMenu } from './PresentMenu';
import { canShareScreen, screenShareOptions } from './screenShare';
import { useDismiss } from './useDismiss';

/** Quanto o menu de áudio espera, com o mouse longe, antes de se recolher. */
const AUDIO_MENU_CLOSE_MS = 2000;

const ICON = 'h-[22px] w-[22px]';

type SplitProps = {
  caretLabel: string;
  menuLabel: string;
  /** O botão de ligar e desligar, à direita da setinha. */
  toggle: ReactNode;
  children: ReactNode;
  width: string;
  /** Some sozinho este tempo depois que o mouse sai. */
  closeAfterLeaveMs?: number;
};

/**
 * Cápsula dupla — [setinha | botão] —: a setinha escolhe o aparelho, o botão
 * liga e desliga. A escolha fica colada ao botão que ela afeta, e não num
 * menu de configurações à parte.
 */
function DeviceSplit({
  caretLabel,
  menuLabel,
  toggle,
  children,
  width,
  closeAfterLeaveMs,
}: SplitProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();
  useDismiss(open, () => setOpen(false), [container]);

  function cancelClose(): void {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
  }

  // O menu cobre o vídeo, e quem já escolheu o aparelho não deveria precisar
  // de um segundo clique para recuperar a imagem. Voltar com o mouse antes do
  // prazo cancela o fechamento.
  function scheduleClose(): void {
    if (closeAfterLeaveMs === undefined) return;
    cancelClose();
    closing.current = setTimeout(() => setOpen(false), closeAfterLeaveMs);
  }

  useEffect(() => {
    if (!open) cancelClose();
    return cancelClose;
  }, [open]);

  return (
    <div ref={container} className="relative">
      <div className="flex h-12 items-center rounded-full bg-[#333537]">
        <button
          type="button"
          aria-label={caretLabel}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen((o) => !o)}
          className={`flex h-12 w-9 shrink-0 items-center justify-center rounded-l-full transition hover:bg-[#3c4043] ${FOCUS_RING} ${
            open ? 'text-[#8ab4f8]' : 'text-[#e8eaed]'
          }`}
        >
          <ChevronUpIcon />
        </button>
        {toggle}
      </div>

      {open && (
        // Flutua acima da barra em vez de crescer dentro dela: os botões não
        // podem dançar quando o menu abre — a mão já está indo no lugar onde
        // o botão estava. A altura máxima é para o celular deitado, que cai
        // nesta barra e tem pouca altura sobrando.
        <div
          id={id}
          role="menu"
          aria-label={menuLabel}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          className={`scroll-slim absolute bottom-[calc(100%+12px)] left-0 z-40 max-h-[calc(100dvh-120px)] max-w-[calc(100vw-32px)] overflow-y-auto rounded-2xl border border-[#3c4043] bg-[#2d2e31] py-1.5 text-[#e8eaed] shadow-[0_16px_40px_rgba(0,0,0,0.55)] ${width}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function SideButton({
  label,
  open,
  onClick,
  children,
}: {
  label: string;
  open: boolean;
  onClick: () => void;
  children: ReactNode;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={open}
      onClick={onClick}
      className={`relative flex h-12 w-12 items-center justify-center rounded-full transition ${FOCUS_RING} ${
        open
          ? 'bg-[#8ab4f8] text-[#202124] hover:bg-[#aecbfa]'
          : 'text-[#e8eaed] hover:bg-[#3c4043]'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * O rodapé da reunião no navegador: hora e sala à esquerda, os controles no
 * centro, pessoas e mensagens à direita — os painéis abrem do lado direito, e
 * o botão fica perto de onde eles aparecem.
 */
export function ControlBar({
  roomName,
  onLeave,
  layout,
  onLayoutChange,
  chatOpen,
  unread,
  onToggleChat,
  peopleOpen,
  peopleCount,
  onTogglePeople,
}: CallControlsProps): JSX.Element {
  const { isScreenShareEnabled, localParticipant } = useLocalParticipant();

  return (
    // Três colunas com as laterais iguais: é o que mantém os controles no
    // centro da tela, e não no centro do espaço que sobrou.
    <div className="grid h-[88px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-5">
      {/* A coluna fica mesmo vazia: escondida por inteiro, ela sairia da
          grade e empurraria os controles para a esquerda. */}
      <div className="min-w-0">
        <div className="hidden min-w-0 items-center gap-3 text-[15px] whitespace-nowrap text-[#e8eaed] min-[900px]:flex">
          <Clock className="tabular-nums" />
          <span aria-hidden="true" className="h-[18px] w-px shrink-0 bg-[#5f6368]" />
          <span className="truncate">{roomName}</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <DeviceSplit
          caretLabel="Escolher microfone e saída de som"
          menuLabel="Áudio"
          width="w-[380px]"
          closeAfterLeaveMs={AUDIO_MENU_CLOSE_MS}
          toggle={<MicToggle className="h-12 w-12" iconClassName={ICON} />}
        >
          <MicSection mode="menu" />
          <OutputSection mode="menu" withTest />
        </DeviceSplit>

        <DeviceSplit
          caretLabel="Escolher câmera"
          menuLabel="Câmera"
          width="w-[340px]"
          toggle={<CameraToggle className="h-12 w-12" iconClassName={ICON} />}
        >
          <SectionHeading mode="menu" icon={<CameraIcon className="h-4 w-4" />}>
            Câmera
          </SectionHeading>
          <DeviceOptions kind="videoinput" label="Câmera" mode="menu" />
        </DeviceSplit>

        {/* Quem já está apresentando sempre vê o botão de parar, mesmo que a
            checagem de suporte mude no meio do caminho. */}
        {(canShareScreen() || isScreenShareEnabled) && (
          <PresentMenu
            sharing={isScreenShareEnabled}
            onPresent={(request) =>
              void localParticipant.setScreenShareEnabled(true, screenShareOptions(request))
            }
            onStop={() => void localParticipant.setScreenShareEnabled(false)}
          />
        )}

        <MoreMenu layout={layout} onLayoutChange={onLayoutChange} />

        <LeaveButton onLeave={onLeave} className="h-12 w-16" iconClassName="h-6 w-6" />
      </div>

      <div className="flex items-center justify-end gap-1">
        <SideButton
          label={peopleLabel(peopleOpen, peopleCount)}
          open={peopleOpen}
          onClick={onTogglePeople}
        >
          <PeopleIcon className={ICON} />
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#5f6368] px-1 text-[11px] text-white"
          >
            {peopleCount}
          </span>
        </SideButton>

        <SideButton label={chatLabel(chatOpen, unread)} open={chatOpen} onClick={onToggleChat}>
          <ChatIcon className={ICON} />
          <UnreadBadge count={chatOpen ? 0 : unread} className="top-1 right-1" />
        </SideButton>
      </div>
    </div>
  );
}
