import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { useChat } from '@livekit/components-react';
import { BarraDeControles } from './BarraDeControles';
import { Chat } from './Chat';
import { GradeDeVideo } from './GradeDeVideo';
import { PainelDePessoas } from './PainelDePessoas';
import { PreviaDeMensagem, type MensagemDePrevia } from './PreviaDeMensagem';
import { useSonsDeParticipantes } from './useSonsDeParticipantes';
import type { Layout } from './layout';

type Props = {
  slug: string;
  onSair: () => void;
};

type PainelLateral = 'nenhum' | 'chat' | 'pessoas';

/**
 * Toda a UI de dentro da reunião. Vive separada da SalaPage porque os hooks do
 * LiveKit (chat, participantes) só funcionam dentro do LiveKitRoom.
 */
export function SalaInterna({ slug, onSair }: Props): JSX.Element {
  const { chatMessages, send, isSending } = useChat();
  useSonsDeParticipantes();

  const [painel, setPainel] = useState<PainelLateral>('nenhum');
  const [layout, setLayout] = useState<Layout>('automatico');
  const [fixado, setFixado] = useState<string | null>(null);
  const [lidasAte, setLidasAte] = useState(0);

  const chatAberto = painel === 'chat';

  // Enquanto o chat está aberto, tudo que chega já conta como lido.
  useEffect(() => {
    if (chatAberto) setLidasAte(chatMessages.length);
  }, [chatAberto, chatMessages.length]);

  const naoLidas = chatAberto ? 0 : Math.max(0, chatMessages.length - lidasAte);

  const ultima = chatMessages.at(-1);
  const previa: MensagemDePrevia | null = useMemo(
    () =>
      !chatAberto && naoLidas > 0 && ultima
        ? {
            id: String(ultima.id ?? ultima.timestamp),
            timestamp: ultima.timestamp,
            message: ultima.message,
            autor: ultima.from?.name || ultima.from?.identity || 'Alguém',
          }
        : null,
    [chatAberto, naoLidas, ultima],
  );

  function alternar(qual: Exclude<PainelLateral, 'nenhum'>): void {
    setPainel((atual) => (atual === qual ? 'nenhum' : qual));
  }

  return (
    <>
      <div className="relative flex min-h-0 flex-1 gap-3 pr-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <GradeDeVideo layout={layout} fixado={fixado} onFixar={setFixado} />
        </div>

        {/* flex + min-h-0: sem isso a aside fica do tamanho do conteúdo em vez
            de acompanhar a altura da tela. Só existe quando há painel aberto —
            um contêiner vazio ainda somaria o gap da linha. */}
        {painel !== 'nenhum' && (
          <div className="flex min-h-0 py-3">
            <Chat
              aberto={chatAberto}
              mensagens={chatMessages}
              enviando={isSending}
              onEnviar={send}
              onFechar={() => setPainel('nenhum')}
            />
            <PainelDePessoas
              aberto={painel === 'pessoas'}
              onFechar={() => setPainel('nenhum')}
              fixado={fixado}
              onFixar={setFixado}
            />
          </div>
        )}

        <PreviaDeMensagem mensagem={previa} onAbrirChat={() => setPainel('chat')} />
      </div>

      <footer className="flex items-center justify-between px-4">
        <span className="hidden w-48 truncate text-sm text-[#e8eaed] sm:block">{slug}</span>
        <BarraDeControles
          onSair={onSair}
          layout={layout}
          onMudarLayout={setLayout}
          chatAberto={chatAberto}
          naoLidas={naoLidas}
          onAlternarChat={() => alternar('chat')}
          pessoasAberto={painel === 'pessoas'}
          onAlternarPessoas={() => alternar('pessoas')}
        />
        <span className="hidden w-48 sm:block" />
      </footer>
    </>
  );
}
