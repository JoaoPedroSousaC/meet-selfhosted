import { useEffect, useRef, useState, type JSX } from 'react';
import { LAYOUTS, type Layout } from './layout';

type Props = {
  layout: Layout;
  onMudar: (layout: Layout) => void;
};

export function SeletorDeLayout({ layout, onMudar }: Props): JSX.Element {
  const [aberto, setAberto] = useState(false);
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

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label="Mudar layout"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-[#3c4043] text-[#e8eaed] transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path
            d="M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z"
            fill="currentColor"
          />
        </svg>
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute bottom-full left-1/2 z-20 mb-3 w-64 -translate-x-1/2 rounded-lg bg-[#3c4043] py-2 shadow-xl"
        >
          <p className="px-4 pt-1 pb-2 text-xs text-[#9aa0a6]">Layout</p>
          {LAYOUTS.map((o) => (
            <button
              key={o.valor}
              type="button"
              role="menuitemradio"
              aria-checked={o.valor === layout}
              aria-label={o.titulo}
              onClick={() => {
                onMudar(o.valor);
                setAberto(false);
              }}
              className="flex w-full items-start gap-2 px-4 py-2 text-left transition hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none"
            >
              <span aria-hidden="true" className="mt-0.5 w-4 shrink-0 text-[#8ab4f8]">
                {o.valor === layout ? '✓' : ''}
              </span>
              <span aria-hidden="true">
                <span className="block text-sm text-[#e8eaed]">{o.titulo}</span>
                <span className="block text-xs text-[#9aa0a6]">{o.descricao}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
