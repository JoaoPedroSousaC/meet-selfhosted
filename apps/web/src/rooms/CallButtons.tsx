import type { JSX, ReactNode } from 'react';
import { useLocalParticipant, useRoomContext } from '@livekit/components-react';
import { CameraIcon, CameraOffIcon, HangUpIcon, MicIcon, MicOffIcon } from './icons';
import type { Layout } from './layout';

/** O que a sala entrega aos controles, seja a barra do celular ou a do navegador. */
export type CallControlsProps = {
  roomName: string;
  onLeave: () => void;
  layout: Layout;
  onLayoutChange: (layout: Layout) => void;
  chatOpen: boolean;
  unread: number;
  onToggleChat: () => void;
  peopleOpen: boolean;
  peopleCount: number;
  onTogglePeople: () => void;
};

/** Foco visível no fundo escuro: o mesmo azul de destaque da sala. */
export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ab4f8]';

export function chatLabel(open: boolean, unread: number): string {
  if (open) return 'Fechar chat';
  if (unread > 0) {
    return `Abrir chat, ${unread} ${unread === 1 ? 'mensagem nova' : 'mensagens novas'}`;
  }
  return 'Abrir chat';
}

/** A contagem vai no nome: a bolinha com o número é só para quem enxerga. */
export function peopleLabel(open: boolean, count: number): string {
  return open ? 'Fechar pessoas' : `Abrir pessoas, ${count} na reunião`;
}

type SizeProps = { className: string; iconClassName: string };

type MediaToggleProps = {
  className: string;
  label: string;
  on: boolean;
  onClick: () => void;
  children: ReactNode;
};

/**
 * Ligado é cinza, desligado é vermelho — a mesma convenção do Meet, e a que
 * permite ver de relance se o próprio microfone está aberto.
 */
function MediaToggle({ label, on, onClick, className, children }: MediaToggleProps): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={`flex shrink-0 items-center justify-center rounded-full transition ${FOCUS_RING} ${
        on
          ? 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
          : 'bg-[#ea4335] text-white hover:bg-[#f28b82]'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function MicToggle({ className, iconClassName }: SizeProps): JSX.Element {
  const { isMicrophoneEnabled, localParticipant } = useLocalParticipant();
  return (
    <MediaToggle
      label={isMicrophoneEnabled ? 'Desligar microfone' : 'Ligar microfone'}
      on={isMicrophoneEnabled}
      onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
      className={className}
    >
      {isMicrophoneEnabled ? (
        <MicIcon className={iconClassName} />
      ) : (
        <MicOffIcon className={iconClassName} />
      )}
    </MediaToggle>
  );
}

export function CameraToggle({ className, iconClassName }: SizeProps): JSX.Element {
  const { isCameraEnabled, localParticipant } = useLocalParticipant();
  return (
    <MediaToggle
      label={isCameraEnabled ? 'Desligar câmera' : 'Ligar câmera'}
      on={isCameraEnabled}
      onClick={() => void localParticipant.setCameraEnabled(!isCameraEnabled)}
      className={className}
    >
      {isCameraEnabled ? (
        <CameraIcon className={iconClassName} />
      ) : (
        <CameraOffIcon className={iconClassName} />
      )}
    </MediaToggle>
  );
}

export function LeaveButton({
  onLeave,
  className,
  iconClassName,
}: SizeProps & { onLeave: () => void }): JSX.Element {
  const room = useRoomContext();

  async function leave(): Promise<void> {
    await room.disconnect();
    onLeave();
  }

  return (
    <button
      type="button"
      aria-label="Sair da reunião"
      onClick={() => void leave()}
      className={`flex shrink-0 items-center justify-center rounded-full bg-[#ea4335] text-white transition hover:bg-[#f28b82] ${FOCUS_RING} ${className}`}
    >
      <HangUpIcon className={iconClassName} />
    </button>
  );
}

/** Mensagens não lidas. O número já está no nome do botão. */
export function UnreadBadge({
  count,
  className,
}: {
  count: number;
  className: string;
}): JSX.Element | null {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className={`absolute flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#ea4335] px-1 text-[11px] font-semibold text-white ${className}`}
    >
      {count > 9 ? '9+' : count}
    </span>
  );
}
