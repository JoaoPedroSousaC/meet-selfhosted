import { useEffect, useState, type JSX } from 'react';

export type PreviewMessage = {
  id: string;
  timestamp: number;
  message: string;
  author: string;
};

type Props = {
  message: PreviewMessage | null;
  onOpenChat: () => void;
};

const VISIBLE_SECONDS = 7;

/**
 * Prévia da última mensagem enquanto o chat está fechado. Existe para o caso
 * real: você está apresentando, alguém escreve, e o contador sozinho não diz
 * se vale interromper.
 */
export function MessagePreview({ message, onOpenChat }: Props): JSX.Element | null {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!message) return;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), VISIBLE_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [message?.id, message]);

  if (!message || !visible) return null;

  return (
    <button
      type="button"
      aria-label={`Abrir o chat — ${message.author} escreveu`}
      onClick={onOpenChat}
      className="absolute bottom-5 left-5 z-10 max-w-xs rounded-lg bg-[#3c4043] px-4 py-3 text-left shadow-xl transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none motion-safe:animate-[fadeIn_150ms_ease-out]"
    >
      <span className="block text-xs text-[#9aa0a6]">{message.author}</span>
      <span className="line-clamp-2 block text-sm text-[#e8eaed]">{message.message}</span>
    </button>
  );
}
