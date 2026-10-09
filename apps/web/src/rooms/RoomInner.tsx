import { useEffect, useMemo, useState, type JSX } from 'react';
import { useChat, useParticipants } from '@livekit/components-react';
import type { CallControlsProps } from './CallButtons';
import { ControlBar } from './ControlBar';
import { Chat } from './Chat';
import { VideoGrid } from './VideoGrid';
import { PeoplePanel } from './PeoplePanel';
import { PhoneCall } from './PhoneCall';
import { MessagePreview, type PreviewMessage } from './MessagePreview';
import { useCompactScreen } from './useCompactScreen';
import { useParticipantSounds } from './useParticipantSounds';
import { useTelemetry } from '../telemetry/useTelemetry';
import type { Layout } from './layout';

type Props = {
  slug: string;
  onLeave: () => void;
  telemetryToken?: string;
  /** `Date.now()` do clique em "Entrar na sala": mede quanto levou para conectar. */
  joinStartedAt: number | null;
};

type SidePanel = 'none' | 'chat' | 'people';

/**
 * Toda a UI de dentro da reunião. Vive separada da RoomPage porque os hooks do
 * LiveKit (chat, participantes) só funcionam dentro do LiveKitRoom.
 */
export function RoomInner({ slug, onLeave, telemetryToken, joinStartedAt }: Props): JSX.Element {
  const { chatMessages, send, isSending } = useChat();
  const participants = useParticipants();
  const compact = useCompactScreen();
  useParticipantSounds();
  useTelemetry(telemetryToken, joinStartedAt);

  const [panel, setPanel] = useState<SidePanel>('none');
  const [layout, setLayout] = useState<Layout>('auto');
  const [pinned, setPinned] = useState<string | null>(null);
  const [readUpTo, setReadUpTo] = useState(0);

  const chatOpen = panel === 'chat';

  // Enquanto o chat está aberto, tudo que chega já conta como lido.
  useEffect(() => {
    if (chatOpen) setReadUpTo(chatMessages.length);
  }, [chatOpen, chatMessages.length]);

  const unread = chatOpen ? 0 : Math.max(0, chatMessages.length - readUpTo);

  const last = chatMessages.at(-1);
  const preview: PreviewMessage | null = useMemo(
    () =>
      !chatOpen && unread > 0 && last
        ? {
            id: String(last.id ?? last.timestamp),
            timestamp: last.timestamp,
            message: last.message,
            author: last.from?.name || last.from?.identity || 'Alguém',
          }
        : null,
    [chatOpen, unread, last],
  );

  function toggle(which: Exclude<SidePanel, 'none'>): void {
    setPanel((current) => (current === which ? 'none' : which));
  }

  const stage = (
    <div className={`relative flex min-h-0 flex-1 ${compact ? '' : 'gap-3 pr-3'}`}>
      <div className="flex min-w-0 flex-1 flex-col">
        <VideoGrid layout={layout} pinned={pinned} onPin={setPinned} />
      </div>

      {/* flex + min-h-0: sem isso a aside fica do tamanho do conteúdo em vez
          de acompanhar a altura da tela. Só existe quando há painel aberto —
          um contêiner vazio ainda somaria o gap da linha.

          No celular o painel cobre a tela inteira, barra e topo inclusive:
          numa tela de 360px não sobra largura para vídeo e chat lado a lado,
          e o painel por cima só do vídeo deixava a barra disputando o mesmo
          dedo com o campo de mensagem. No navegador ele cobre só o vídeo até
          o lg, e dali para cima divide a linha com ele. */}
      {panel !== 'none' && (
        <div
          data-testid="painel-lateral"
          className={
            compact
              ? 'fixed inset-0 z-50 flex'
              : 'absolute inset-0 z-20 flex min-h-0 p-3 lg:static lg:p-0 lg:pt-3'
          }
        >
          <Chat
            open={chatOpen}
            messages={chatMessages}
            sending={isSending}
            onSend={send}
            onClose={() => setPanel('none')}
          />
          <PeoplePanel
            open={panel === 'people'}
            onClose={() => setPanel('none')}
            pinned={pinned}
            onPin={setPinned}
          />
        </div>
      )}

      <MessagePreview message={preview} onOpenChat={() => setPanel('chat')} />
    </div>
  );

  const controls: CallControlsProps = {
    roomName: slug,
    onLeave,
    layout,
    onLayoutChange: setLayout,
    chatOpen,
    unread,
    onToggleChat: () => toggle('chat'),
    peopleOpen: panel === 'people',
    peopleCount: participants.length,
    onTogglePeople: () => toggle('people'),
  };

  if (compact) {
    return (
      <PhoneCall {...controls} onOpenPeople={() => setPanel('people')}>
        {stage}
      </PhoneCall>
    );
  }

  return (
    <>
      {stage}
      <footer className="shrink-0">
        <ControlBar {...controls} />
      </footer>
    </>
  );
}
