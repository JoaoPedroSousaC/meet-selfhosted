import { useRef, useState, type JSX } from 'react';
import { FOCUS_RING } from './CallButtons';
import { ScreenIcon } from './icons';
import { useDismiss } from './useDismiss';

export type Surface = 'monitor' | 'window' | 'browser';

export type PresentRequest = {
  surface: Surface;
  withAudio: boolean;
};

type Props = {
  sharing: boolean;
  onPresent: (request: PresentRequest) => void;
  onStop: () => void;
};

const OPTIONS: Array<{ surface: Surface; title: string; description: string }> = [
  { surface: 'monitor', title: 'A tela inteira', description: 'Tudo o que você vê' },
  { surface: 'window', title: 'Uma janela', description: 'Um aplicativo só' },
  { surface: 'browser', title: 'Uma aba do navegador', description: 'Melhor para vídeo' },
];

/**
 * O diálogo que escolhe o que compartilhar é do navegador e não pode ser
 * substituído — por segurança, ninguém consegue decidir isso pelo usuário. O
 * que este menu faz é dizer ao navegador em qual aba abrir e permitir escolher
 * o áudio antes, que o diálogo nativo não pergunta de forma clara.
 */
export function PresentMenu({ sharing, onPresent, onStop }: Props): JSX.Element {
  const [open, setOpen] = useState(false);
  const [withAudio, setWithAudio] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), [container]);

  if (sharing) {
    return (
      <button
        type="button"
        aria-label="Parar de apresentar"
        onClick={onStop}
        // Vermelho e ícone cortado: enquanto apresenta, este botão só faz uma
        // coisa, e ela é interromper. Repetir o ícone de compartilhar deixaria
        // ambíguo se ele começa ou para.
        className={`flex h-12 w-12 items-center justify-center rounded-full bg-[#ea4335] text-white transition hover:bg-[#f28b82] ${FOCUS_RING}`}
      >
        <ScreenOffIcon className="h-[22px] w-[22px]" />
      </button>
    );
  }

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label="Apresentar agora"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((a) => !a)}
        className={`flex h-12 w-12 items-center justify-center rounded-full transition ${FOCUS_RING} ${
          open
            ? 'bg-[#8ab4f8] text-[#202124] hover:bg-[#aecbfa]'
            : 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
        }`}
      >
        <ScreenIcon className="h-[22px] w-[22px]" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-[calc(100%+12px)] left-1/2 z-40 w-72 -translate-x-1/2 rounded-2xl border border-[#3c4043] bg-[#2d2e31] py-2 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
        >
          <p className="px-4 pt-1 pb-2 text-xs text-[#9aa0a6]">Apresentar</p>

          {OPTIONS.map((o) => (
            <button
              key={o.surface}
              type="button"
              role="menuitem"
              // Nome acessível é o título; a descrição é apoio visual.
              aria-label={o.title}
              onClick={() => {
                onPresent({ surface: o.surface, withAudio });
                setOpen(false);
              }}
              className="block w-full px-4 py-2 text-left transition hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none"
            >
              <span aria-hidden="true" className="block text-sm text-[#e8eaed]">
                {o.title}
              </span>
              <span aria-hidden="true" className="block text-xs text-[#9aa0a6]">
                {o.description}
              </span>
            </button>
          ))}

          <label className="mt-1 flex cursor-pointer items-center gap-2 border-t border-white/10 px-4 pt-3 pb-1 text-sm text-[#e8eaed]">
            <input
              type="checkbox"
              checked={withAudio}
              onChange={(e) => setWithAudio(e.target.checked)}
              className="accent-[#8ab4f8]"
            />
            Compartilhar áudio
          </label>
        </div>
      )}
    </div>
  );
}

function ScreenOffIcon({ className }: { className: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M2.3 1L1 2.3l2 2V16a2 2 0 002 2h5v2h6v-2h1.7l3 3 1.3-1.3L2.3 1zM5 16V6.3L14.7 16H5zm16-1.3V6a2 2 0 00-2-2H7.8l2 2H19v7.2l2 1.5z"
        fill="currentColor"
      />
    </svg>
  );
}
