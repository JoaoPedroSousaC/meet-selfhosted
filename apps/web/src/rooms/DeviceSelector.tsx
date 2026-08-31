import { useEffect, useRef, useState, type JSX } from 'react';
import { useMediaDeviceSelect } from '@livekit/components-react';

type Props = {
  kind: MediaDeviceKind;
  label: string;
};

/**
 * Troca de microfone ou câmera sem sair da reunião. O SDK republica a track no
 * mesmo publisher, então quem está do outro lado não vê a pessoa sair e voltar.
 */
export function DeviceSelector({ kind, label }: Props): JSX.Element {
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind });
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
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((a) => !a)}
        className="flex h-6 w-6 items-center justify-center rounded-full text-[#e8eaed] transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path d="M7 14l5-5 5 5z" fill="currentColor" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-1/2 z-20 mb-2 w-64 -translate-x-1/2 rounded-lg bg-[#3c4043] py-2 shadow-xl"
        >
          {devices.map((d, i) => (
            <button
              key={d.deviceId}
              type="button"
              role="menuitemradio"
              aria-checked={d.deviceId === activeDeviceId}
              // O nome acessível é só o do dispositivo: o ✓ é redundante com
              // aria-checked e poluiria a leitura em leitor de tela.
              aria-label={d.label || `Dispositivo ${i + 1}`}
              onClick={() => {
                void setActiveMediaDevice(d.deviceId);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-[#e8eaed] transition hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none"
            >
              <span aria-hidden="true" className="w-4 shrink-0 text-[#8ab4f8]">
                {d.deviceId === activeDeviceId ? '✓' : ''}
              </span>
              {/* Sem permissão concedida o navegador devolve label vazio. */}
              <span aria-hidden="true" className="truncate">
                {d.label || `Dispositivo ${i + 1}`}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
