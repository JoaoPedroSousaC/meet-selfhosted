import { useEffect, useState, type JSX } from 'react';

export type MensagemDePrevia = {
  id: string;
  timestamp: number;
  message: string;
  autor: string;
};

type Props = {
  mensagem: MensagemDePrevia | null;
  onAbrirChat: () => void;
};

const SEGUNDOS_VISIVEL = 7;

/**
 * Prévia da última mensagem enquanto o chat está fechado. Existe para o caso
 * real: você está apresentando, alguém escreve, e o contador sozinho não diz
 * se vale interromper.
 */
export function PreviaDeMensagem({ mensagem, onAbrirChat }: Props): JSX.Element | null {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    if (!mensagem) return;
    setVisivel(true);
    const timer = setTimeout(() => setVisivel(false), SEGUNDOS_VISIVEL * 1000);
    return () => clearTimeout(timer);
  }, [mensagem?.id, mensagem]);

  if (!mensagem || !visivel) return null;

  return (
    <button
      type="button"
      aria-label={`Abrir o chat — ${mensagem.autor} escreveu`}
      onClick={onAbrirChat}
      className="absolute bottom-5 left-5 z-10 max-w-xs rounded-lg bg-[#3c4043] px-4 py-3 text-left shadow-xl transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none motion-safe:animate-[fadeIn_150ms_ease-out]"
    >
      <span className="block text-xs text-[#9aa0a6]">{mensagem.autor}</span>
      <span className="line-clamp-2 block text-sm text-[#e8eaed]">{mensagem.message}</span>
    </button>
  );
}
