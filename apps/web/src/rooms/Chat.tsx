import { useEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import { CloseIcon, SendIcon } from './icons';

export type ChatMessage = {
  id?: string;
  timestamp: number;
  message: string;
  from?: { identity: string; name?: string };
};

type Props = {
  open: boolean;
  messages: ChatMessage[];
  sending: boolean;
  onSend: (text: string) => Promise<unknown>;
  onClose: () => void;
};

function time(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Os painéis laterais seguem o tema escuro da sala: um painel branco ao lado
 * do vídeo ofuscava a reunião, e no celular, onde o painel cobre a tela toda,
 * era um clarão a cada mensagem aberta.
 */
export const PANEL =
  'flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden bg-[#2d2e31] text-[#e8eaed] sm:rounded-2xl lg:w-[360px]';

export const PANEL_HEADER = 'flex min-h-14 shrink-0 items-center justify-between py-2 pr-2 pl-5';

export const PANEL_CLOSE =
  'flex h-11 w-11 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-[#3c4043] hover:text-[#e8eaed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ab4f8]';

export function Chat({ open, messages, sending, onSend, onClose }: Props): JSX.Element | null {
  const [text, setText] = useState('');
  const listEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  if (!open) return null;

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    await onSend(trimmed);
    setText('');
  }

  return (
    <aside className={PANEL}>
      <header className={PANEL_HEADER}>
        <h2 className="text-base font-medium">Mensagens</h2>
        <button type="button" aria-label="Fechar chat" onClick={onClose} className={PANEL_CLOSE}>
          <CloseIcon />
        </button>
      </header>

      <div className="scroll-slim flex-1 space-y-4 overflow-y-auto px-5 pt-1 pb-3 text-sm">
        {/* Fica no topo mesmo com a conversa andando: quem chega no meio da
            reunião também precisa saber que o que escrever vai sumir. */}
        <p className="rounded-[10px] bg-[#26272a] px-3 py-2.5 text-[12.5px] text-[#9aa0a6]">
          As mensagens só ficam visíveis para quem está na chamada e somem quando ela termina.
        </p>
        {messages.map((m) => (
          <div key={m.id ?? m.timestamp}>
            <p className="flex items-baseline gap-2">
              <span className="font-medium">{m.from?.name || m.from?.identity}</span>
              <span className="text-xs text-[#9aa0a6]">{time(m.timestamp)}</span>
            </p>
            <p className="mt-0.5 break-words text-[#dadce0]">{m.message}</p>
          </div>
        ))}
        <div ref={listEnd} />
      </div>

      <form onSubmit={submit} className="px-4 pb-4">
        <label htmlFor="message" className="sr-only">
          Mensagem
        </label>
        <div className="flex min-h-12 items-center gap-1 rounded-full bg-[#3c4043] pr-1 pl-4 focus-within:ring-2 focus-within:ring-[#8ab4f8]">
          {/* 16px no celular: abaixo disso o Safari do iPhone dá zoom na página
              ao focar o campo, e a reunião fica cortada até a pessoa desfazer. */}
          <input
            id="message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enviar mensagem para todos"
            className="min-w-0 flex-1 bg-transparent py-2 text-base text-[#e8eaed] placeholder:text-[#9aa0a6] focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            aria-label="Enviar"
            disabled={sending}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#8ab4f8] transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#8ab4f8] disabled:opacity-40"
          >
            <SendIcon />
          </button>
        </div>
      </form>
    </aside>
  );
}
