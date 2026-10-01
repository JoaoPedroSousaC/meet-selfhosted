import { useEffect, useMemo, useState, type JSX } from 'react';
import { useChat } from '@livekit/components-react';
import { ControlBar } from './ControlBar';
import { Chat } from './Chat';
import { VideoGrid } from './VideoGrid';
import { PeoplePanel } from './PeoplePanel';
import { MessagePreview, type PreviewMessage } from './MessagePreview';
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

  return (
    <>
      <div className="relative flex min-h-0 flex-1 gap-3 pr-0 sm:pr-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <VideoGrid layout={layout} pinned={pinned} onPin={setPinned} />
        </div>

        {/* flex + min-h-0: sem isso a aside fica do tamanho do conteúdo em vez
            de acompanhar a altura da tela. Só existe quando há painel aberto —
            um contêiner vazio ainda somaria o gap da linha.

            No celular o painel cobre o vídeo em vez de dividir a linha com
            ele: lado a lado, os 320px do chat não sobravam de uma tela de
            360px, e a reunião virava uma tira preta. */}
        {panel !== 'none' && (
          <div className="absolute inset-0 z-20 flex min-h-0 p-3 lg:static lg:p-0 lg:py-3">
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

      <footer className="flex items-center justify-between px-2 sm:px-4">
        <span className="hidden w-48 truncate text-sm text-[#e8eaed] sm:block">{slug}</span>
        <ControlBar
          onLeave={onLeave}
          layout={layout}
          onLayoutChange={setLayout}
          chatOpen={chatOpen}
          unread={unread}
          onToggleChat={() => toggle('chat')}
          peopleOpen={panel === 'people'}
          onTogglePeople={() => toggle('people')}
        />
        <span className="hidden w-48 sm:block" />
      </footer>
    </>
  );
}
