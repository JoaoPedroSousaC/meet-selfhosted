import { useEffect, useRef, useState, type JSX } from 'react';
import { useMediaDeviceSelect } from '@livekit/components-react';

type Props = {
  kind: MediaDeviceKind;
  rotulo: string;
};

/**
 * Troca de microfone ou câmera sem sair da reunião. O SDK republica a track no
 * mesmo publisher, então quem está do outro lado não vê a pessoa sair e voltar.
 */
export function SeletorDeDispositivo({ kind, rotulo }: Props): JSX.Element {
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind });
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
        aria-label={rotulo}
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
        className="flex h-6 w-6 items-center justify-center rounded-full text-[#e8eaed] transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path d="M7 14l5-5 5 5z" fill="currentColor" />
        </svg>
      </button>

      {aberto && (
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
                setAberto(false);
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
