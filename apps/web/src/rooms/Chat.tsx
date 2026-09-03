import { useEffect, useRef, useState, type FormEvent, type JSX } from 'react';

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
    <aside className="flex h-full min-h-0 w-full shrink-0 flex-col rounded-lg bg-white lg:w-80">
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-base text-slate-800">Mensagens</h2>
        <button
          type="button"
          aria-label="Fechar chat"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#1a73e8] focus-visible:outline-none"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path
              d="M19 6.4L17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"
              fill="currentColor"
            />
          </svg>
        </button>
      </header>

      <div className="scroll-slim flex-1 space-y-4 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-500">
            As mensagens só ficam visíveis para quem está na chamada e somem quando ela termina.
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id ?? m.timestamp}>
              <p className="flex items-baseline gap-2">
                <span className="text-sm font-medium text-slate-800">
                  {m.from?.name || m.from?.identity}
                </span>
                <span className="text-xs text-slate-400">{time(m.timestamp)}</span>
              </p>
              <p className="text-sm break-words text-slate-700">{m.message}</p>
            </div>
          ))
        )}
        <div ref={listEnd} />
      </div>

      <form onSubmit={submit} className="px-4 pb-4">
        <label htmlFor="message" className="sr-only">
          Mensagem
        </label>
        <div className="flex items-center gap-2 rounded-full bg-slate-100 py-1 pr-1 pl-4">
          <input
            id="message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enviar mensagem para todos"
            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-slate-800 placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Enviar"
            disabled={sending}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#1a73e8] transition hover:bg-white disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[#1a73e8] focus-visible:outline-none"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" fill="currentColor" />
            </svg>
          </button>
        </div>
      </form>
    </aside>
  );
}
