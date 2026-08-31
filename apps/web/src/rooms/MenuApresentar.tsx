import { useEffect, useRef, useState, type JSX } from 'react';

export type Superficie = 'monitor' | 'window' | 'browser';

export type PedidoDeApresentacao = {
  superficie: Superficie;
  comAudio: boolean;
};

type Props = {
  compartilhando: boolean;
  onApresentar: (pedido: PedidoDeApresentacao) => void;
  onParar: () => void;
};

const OPCOES: Array<{ superficie: Superficie; titulo: string; descricao: string }> = [
  { superficie: 'monitor', titulo: 'A tela inteira', descricao: 'Tudo o que você vê' },
  { superficie: 'window', titulo: 'Uma janela', descricao: 'Um aplicativo só' },
  { superficie: 'browser', titulo: 'Uma aba do navegador', descricao: 'Melhor para vídeo' },
];

/**
 * O diálogo que escolhe o que compartilhar é do navegador e não pode ser
 * substituído — por segurança, ninguém consegue decidir isso pelo usuário. O
 * que este menu faz é dizer ao navegador em qual aba abrir e permitir escolher
 * o áudio antes, que o diálogo nativo não pergunta de forma clara.
 */
export function MenuApresentar({ compartilhando, onApresentar, onParar }: Props): JSX.Element {
  const [aberto, setAberto] = useState(false);
  const [comAudio, setComAudio] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;

    function aoTeclar(e: KeyboardEvent): void {
      if (e.key === 'Escape') setAberto(false);
    }
    function aoClicarFora(e: MouseEvent): void {
      if (!container.current?.contains(e.target as Node)) setAberto(false);
    }

    document.addEventListener('keydown', aoTeclar);
    document.addEventListener('mousedown', aoClicarFora);
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      document.removeEventListener('mousedown', aoClicarFora);
    };
  }, [aberto]);

  if (compartilhando) {
    return (
      <button
        type="button"
        aria-label="Parar de apresentar"
        onClick={onParar}
        // Vermelho e ícone cortado: enquanto apresenta, este botão só faz uma
        // coisa, e ela é interromper. Repetir o ícone de compartilhar deixaria
        // ambíguo se ele começa ou para.
        className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ea4335] text-white transition hover:bg-[#f28b82] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
      >
        <IconeTelaCortada />
      </button>
    );
  }

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label="Apresentar agora"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-[#3c4043] text-[#e8eaed] transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
      >
        <IconeTela />
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute bottom-full left-1/2 z-20 mb-3 w-72 -translate-x-1/2 rounded-lg bg-[#3c4043] py-2 shadow-xl"
        >
          <p className="px-4 pt-1 pb-2 text-xs text-[#9aa0a6]">Apresentar</p>

          {OPCOES.map((o) => (
            <button
              key={o.superficie}
              type="button"
              role="menuitem"
              // Nome acessível é o título; a descrição é apoio visual.
              aria-label={o.titulo}
              onClick={() => {
                onApresentar({ superficie: o.superficie, comAudio });
                setAberto(false);
              }}
              className="block w-full px-4 py-2 text-left transition hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none"
            >
              <span aria-hidden="true" className="block text-sm text-[#e8eaed]">
                {o.titulo}
              </span>
              <span aria-hidden="true" className="block text-xs text-[#9aa0a6]">
                {o.descricao}
              </span>
            </button>
          ))}

          <label className="mt-1 flex cursor-pointer items-center gap-2 border-t border-white/10 px-4 pt-3 pb-1 text-sm text-[#e8eaed]">
            <input
              type="checkbox"
              checked={comAudio}
              onChange={(e) => setComAudio(e.target.checked)}
              className="accent-[#8ab4f8]"
            />
            Compartilhar áudio
          </label>
        </div>
      )}
    </div>
  );
}

function IconeTelaCortada(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M2.3 1L1 2.3l2 2V16a2 2 0 002 2h5v2h6v-2h1.7l3 3 1.3-1.3L2.3 1zM5 16V6.3L14.7 16H5zm16-1.3V6a2 2 0 00-2-2H7.8l2 2H19v7.2l2 1.5z"
        fill="currentColor"
      />
    </svg>
  );
}

function IconeTela(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M20 4H4a2 2 0 00-2 2v10a2 2 0 002 2h5v2h6v-2h5a2 2 0 002-2V6a2 2 0 00-2-2zm0 12H4V6h16v10z"
        fill="currentColor"
      />
    </svg>
  );
}
