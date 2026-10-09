import { useEffect, useRef, useState, type JSX } from 'react';
import { FOCUS_RING } from './CallButtons';
import { FullscreenExitIcon, FullscreenIcon, MoreIcon } from './icons';
import type { Layout } from './layout';
import { LayoutOptions } from './LayoutSelector';
import { SectionHeading } from './OptionRow';
import { useDismiss } from './useDismiss';

type Fullscreen = { supported: boolean; active: boolean; toggle: () => void };

/**
 * Tela cheia da reunião inteira, e não de um vídeo só: é a sala que se quer
 * maior, com a barra junto. O rótulo acompanha o estado — Esc e o gesto do
 * sistema também saem, e o menu precisa saber disso.
 */
function useFullscreen(): Fullscreen {
  const [active, setActive] = useState(() => document.fullscreenElement != null);

  useEffect(() => {
    const sync = (): void => setActive(document.fullscreenElement != null);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  return {
    // O Safari do iPhone não põe página em tela cheia; lá a opção some.
    supported: document.fullscreenEnabled === true,
    active,
    toggle() {
      // Recusado (sem gesto, política da página): continua como estava, e o
      // rótulo, que segue o evento, também.
      const request = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
      void request.catch(() => undefined);
    },
  };
}

type Props = {
  layout: Layout;
  onLayoutChange: (layout: Layout) => void;
};

/**
 * O que não precisa de botão próprio na barra: o layout, que se escolhe uma
 * vez por reunião, e a tela cheia.
 */
export function MoreMenu({ layout, onLayoutChange }: Props): JSX.Element {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen();
  useDismiss(open, () => setOpen(false), [container]);

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label="Mais opções"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition ${FOCUS_RING} ${
          open
            ? 'bg-[#8ab4f8] text-[#202124] hover:bg-[#aecbfa]'
            : 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
        }`}
      >
        <MoreIcon className="h-[22px] w-[22px]" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Mais opções"
          className="absolute bottom-[calc(100%+12px)] left-1/2 z-40 w-[300px] -translate-x-1/2 rounded-2xl border border-[#3c4043] bg-[#2d2e31] py-1.5 text-[#e8eaed] shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
        >
          <SectionHeading mode="menu">Layout</SectionHeading>
          <LayoutOptions
            layout={layout}
            mode="menu"
            onChange={(next) => {
              onLayoutChange(next);
              setOpen(false);
            }}
          />

          {fullscreen.supported && (
            <>
              <div role="separator" className="my-1.5 h-px bg-[#3c4043]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  fullscreen.toggle();
                  setOpen(false);
                }}
                className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left text-sm text-[#e8eaed] transition hover:bg-white/[0.06] focus-visible:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none focus-visible:ring-inset"
              >
                <span
                  aria-hidden="true"
                  className="flex h-5 w-5 shrink-0 items-center justify-center text-[#9aa0a6]"
                >
                  {fullscreen.active ? (
                    <FullscreenExitIcon className="h-[18px] w-[18px]" />
                  ) : (
                    <FullscreenIcon className="h-[18px] w-[18px]" />
                  )}
                </span>
                {fullscreen.active ? 'Sair da tela cheia' : 'Tela cheia'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
