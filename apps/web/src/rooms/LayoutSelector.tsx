import { useEffect, useRef, useState, type JSX } from 'react';
import { LAYOUTS, type Layout } from './layout';

type Props = {
  layout: Layout;
  onChange: (layout: Layout) => void;
};

export function LayoutSelector({ layout, onChange }: Props): JSX.Element {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') setOpen(false);
    }
    function onClickOutside(e: MouseEvent): void {
      if (!container.current?.contains(e.target as Node)) setOpen(false);
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label="Mudar layout"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((a) => !a)}
        className="flex h-10 w-10 items-center sm:h-12 sm:w-12 justify-center rounded-full bg-[#3c4043] text-[#e8eaed] transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path
            d="M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z"
            fill="currentColor"
          />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-1/2 z-20 mb-3 w-64 -translate-x-1/2 rounded-lg bg-[#3c4043] py-2 shadow-xl"
        >
          <p className="px-4 pt-1 pb-2 text-xs text-[#9aa0a6]">Layout</p>
          {LAYOUTS.map((o) => (
            <button
              key={o.value}
              type="button"
              role="menuitemradio"
              aria-checked={o.value === layout}
              aria-label={o.title}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              className="flex w-full items-start gap-2 px-4 py-2 text-left transition hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none"
            >
              <span aria-hidden="true" className="mt-0.5 w-4 shrink-0 text-[#8ab4f8]">
                {o.value === layout ? '✓' : ''}
              </span>
              <span aria-hidden="true">
                <span className="block text-sm text-[#e8eaed]">{o.title}</span>
                <span className="block text-xs text-[#9aa0a6]">{o.description}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
