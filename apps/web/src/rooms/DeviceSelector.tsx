import { useEffect, useRef, useState, type JSX } from 'react';
import { Track } from 'livekit-client';
import {
  useLocalParticipant,
  useMediaDeviceSelect,
  useMultibandTrackVolume,
} from '@livekit/components-react';

type Props = {
  kind: MediaDeviceKind;
  label: string;
  /**
   * `caret` é a setinha colada no botão de mídia; `pill` é a barra larga com
   * ícone e o nome do aparelho em uso, como a do Meet — as duas dividem a
   * largura do container dos controles.
   */
  variant?: 'caret' | 'pill';
};

/**
 * Troca de microfone ou câmera sem sair da reunião. O SDK republica a track no
 * mesmo publisher, então quem está do outro lado não vê a pessoa sair e voltar.
 *
 * No menu de áudio entra também a saída de som, como no Meet: quem abre o menu
 * do microfone está mexendo em áudio, e separar entrada de saída em dois botões
 * só faria procurar em dois lugares.
 */
export function DeviceSelector({ kind, label, variant = 'caret' }: Props): JSX.Element | null {
  const { devices, activeDeviceId } = useMediaDeviceSelect({ kind });
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const isMic = kind === 'audioinput';
  const isPill = variant === 'pill';
  const active = devices.find((d) => d.deviceId === activeDeviceId) ?? devices[0];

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

  // Sem aparelho não há o que trocar: é o caso da saída de som no Safari e no
  // Firefox, que não implementam setSinkId e não listam nenhuma.
  if (isPill && devices.length === 0) return null;

  const activeName = active?.label || 'Padrão';

  return (
    <div ref={container} className={isPill ? 'relative min-w-0 flex-1' : 'relative'}>
      <button
        type="button"
        // O nome em uso entra no rótulo acessível: na pílula ele é a
        // informação principal, e um leitor de tela precisa dele tanto quanto
        // quem enxerga o texto.
        aria-label={isPill ? `${label}, em uso: ${activeName}` : label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((a) => !a)}
        className={
          isPill
            ? 'flex w-full items-center gap-2 rounded-full bg-[#3c4043] py-2 pr-3 pl-4 text-sm text-[#e8eaed] transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none'
            : 'hidden h-6 w-6 items-center justify-center rounded-full text-[#e8eaed] transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none sm:flex'
        }
      >
        {isPill && (
          <span aria-hidden="true" className="shrink-0 text-[#9aa0a6]">
            {isMic ? <MicGlyph /> : <SpeakerGlyph />}
          </span>
        )}
        {/* Na pílula o nome tem largura fixa e pode ser longo: aqui truncar é
            certo, porque a lista aberta mostra o nome inteiro. */}
        {isPill && (
          <span aria-hidden="true" className="min-w-0 flex-1 truncate text-left">
            {activeName}
          </span>
        )}
        <svg
          viewBox="0 0 24 24"
          className={isPill ? 'h-4 w-4 shrink-0 text-[#9aa0a6]' : 'h-4 w-4'}
          aria-hidden="true"
        >
          <path d={open ? 'M7 14l5-5 5 5z' : 'M7 10l5 5 5-5z'} fill="currentColor" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute bottom-full z-20 mb-2 overflow-hidden rounded-lg bg-[#3c4043] shadow-xl ${
            isPill ? 'left-0 w-full min-w-64' : 'left-1/2 w-80 max-w-[90vw] -translate-x-1/2'
          }`}
        >
          <DeviceList kind={kind} onPick={() => setOpen(false)} />
          {isMic && <MicLevel />}
        </div>
      )}
    </div>
  );
}

function MicGlyph(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V21h2v-3.08A7 7 0 0019 11h-2z"
        fill="currentColor"
      />
    </svg>
  );
}

function SpeakerGlyph(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 00-2.5-4v8a4.5 4.5 0 002.5-4zM14 3.2v2.1a6.8 6.8 0 010 13.4v2.1a8.8 8.8 0 000-17.6z"
        fill="currentColor"
      />
    </svg>
  );
}

/** A lista de um tipo de dispositivo, com o que está em uso marcado. */
function DeviceList({ kind, onPick }: { kind: MediaDeviceKind; onPick: () => void }): JSX.Element {
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind });

  return (
    <>
      {devices.map((d, i) => {
        const active = d.deviceId === activeDeviceId;
        return (
          <button
            key={d.deviceId}
            type="button"
            role="menuitemradio"
            aria-checked={active}
            // O nome acessível é só o do dispositivo: o ✓ é redundante com
            // aria-checked e poluiria a leitura em leitor de tela.
            aria-label={d.label || `Dispositivo ${i + 1}`}
            onClick={() => {
              void setActiveMediaDevice(d.deviceId);
              onPick();
            }}
            // Nome centralizado com o ✓ ancorado à esquerda, como no Meet: o
            // texto fica no eixo do menu independentemente do tamanho do nome.
            className={`relative w-full px-9 py-2.5 text-center text-sm text-[#e8eaed] transition first:border-t-0 hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none ${
              i > 0 ? 'border-t border-white/10' : ''
            } ${active ? 'bg-white/10' : ''}`}
          >
            <span aria-hidden="true" className="absolute top-2.5 left-4 text-[#8ab4f8]">
              {active ? '✓' : ''}
            </span>
            {/* Quebra em duas linhas em vez de truncar: nome de placa de som
                é longo, e "Áudio interno Estéreo analó…" não diz qual é. */}
            <span aria-hidden="true" className="block break-words">
              {/* Sem permissão concedida o navegador devolve label vazio. */}
              {d.label || `Dispositivo ${i + 1}`}
            </span>
            {d.deviceId === 'default' && (
              <span aria-hidden="true" className="block text-xs text-[#9aa0a6]">
                Padrão do sistema
              </span>
            )}
          </button>
        );
      })}
    </>
  );
}

/**
 * Quanto o microfone está captando agora. Escolher entrada às cegas é o
 * problema que ele resolve: fala-se uma frase e vê-se qual das entradas se
 * mexe. Só existe enquanto o menu está aberto — o analisador de áudio vive
 * com o componente, e ninguém precisa dele com o menu fechado.
 */
function MicLevel(): JSX.Element {
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const track = localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
  const [band = 0] = useMultibandTrackVolume(track, { bands: 1 });
  const level = Math.round(Math.min(1, Math.max(0, band)) * 100);

  // Com o microfone mudo o medidor só saberia desenhar silêncio, e silêncio
  // aqui parece defeito do aparelho escolhido. O convite explica o que fazer.
  if (!isMicrophoneEnabled) {
    return (
      <div className="flex items-center gap-3 border-t border-white/10 px-4 py-3 text-sm text-[#9aa0a6]">
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path
            d="M15 11V5a3 3 0 00-5.9-.7L15 10.2V11zM4.3 3L3 4.3l6 6V11a3 3 0 004.6 2.5l1.4 1.4A5 5 0 017 11H5a7 7 0 006 6.9V21h2v-3.1a7 7 0 003-1.2l3.7 3.6 1.3-1.3L4.3 3z"
            fill="currentColor"
          />
        </svg>
        Ligue e teste seu microfone
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 border-t border-white/10 px-4 py-3">
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#9aa0a6]" aria-hidden="true">
        <path
          d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V21h2v-3.08A7 7 0 0019 11h-2z"
          fill="currentColor"
        />
      </svg>
      <div
        role="meter"
        aria-label="Nível do microfone"
        aria-valuenow={level}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e8eaed]"
      >
        <div
          aria-hidden="true"
          style={{ width: `${level}%` }}
          className="h-full rounded-full bg-[#8ab4f8] transition-[width] duration-75"
        />
      </div>
    </div>
  );
}
