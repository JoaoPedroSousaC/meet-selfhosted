import { useEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import { useChat } from '@livekit/components-react';

type Props = {
  aberto: boolean;
  onFechar: () => void;
};

export function Chat({ aberto, onFechar }: Props): JSX.Element | null {
  const { chatMessages, send, isSending } = useChat();
  const [texto, setTexto] = useState('');
  const fimDaLista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fimDaLista.current?.scrollIntoView({ block: 'end' });
  }, [chatMessages.length]);

  if (!aberto) return null;

  async function enviar(e: FormEvent): Promise<void> {
    e.preventDefault();
    const limpo = texto.trim();
    if (!limpo) return;
    await send(limpo);
    setTexto('');
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-l border-slate-800 bg-slate-900 lg:w-80">
      <header className="flex items-center justify-between border-b border-slate-800 p-3">
        <h2 className="text-sm font-medium text-slate-200">Chat</h2>
        <button
          type="button"
          aria-label="Fechar chat"
          onClick={onFechar}
          className="text-slate-400 hover:text-slate-200"
        >
          ✕
        </button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {chatMessages.length === 0 && (
          <p className="text-sm text-slate-500">Nenhuma mensagem ainda.</p>
        )}
        {chatMessages.map((m) => (
          <div key={m.id ?? m.timestamp}>
            <p className="text-xs text-slate-400">{m.from?.name || m.from?.identity}</p>
            <p className="text-sm break-words text-slate-100">{m.message}</p>
          </div>
        ))}
        <div ref={fimDaLista} />
      </div>

      <form onSubmit={enviar} className="border-t border-slate-800 p-3">
        <label htmlFor="mensagem" className="sr-only">
          Mensagem
        </label>
        <div className="flex gap-2">
          <input
            id="mensagem"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Mensagem para todos"
            className="min-w-0 flex-1 rounded bg-slate-800 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={isSending}
            className="rounded bg-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            Enviar
          </button>
        </div>
      </form>
    </aside>
  );
}
