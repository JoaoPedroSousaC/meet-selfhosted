import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { reportMediaError } from '../telemetry/pendingErrors';

export type SelectedDevices = {
  videoDeviceId: string | null;
  audioDeviceId: string | null;
};

type Props = {
  roomName: string;
  displayName?: string;
  onJoin: (devices: SelectedDevices) => void;
};

type Device = { deviceId: string; label: string };

/**
 * Permissão pedida por tipo, e não num getUserMedia só: pedir vídeo e áudio
 * juntos faz negar a câmera derrubar o microfone junto — e quem não tem webcam
 * perdia o microfone sem ter feito nada.
 */
async function canUse(constraints: MediaStreamConstraints): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch (error) {
    // Vai junto com a telemetria quando a pessoa entrar: é o que explica, no
    // painel, por que alguém está na reunião sem câmera ou sem microfone.
    reportMediaError(constraints.video ? 'camera' : 'microphone', error);
    return false;
  }
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

/** Mesma convenção da barra da sala: ligado é cinza, desligado é vermelho. */
function Toggle({
  label,
  on,
  disabled,
  onClick,
  children,
}: {
  label: string;
  on: boolean;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
        on
          ? 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
          : 'bg-[#ea4335] text-white hover:bg-[#f28b82]'
      }`}
    >
      {children}
    </button>
  );
}

function CameraIcon({ on }: { on: boolean }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      {on ? (
        <path
          d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z"
          fill="currentColor"
        />
      ) : (
        <path
          d="M21 6.5l-4 4V7a1 1 0 00-1-1H9.8l11 11 .2-.2v-10zM3.3 2L2 3.3l2.3 2.3A1 1 0 003 6.6V17a1 1 0 001 1h11.7l3 3 1.3-1.3L3.3 2z"
          fill="currentColor"
        />
      )}
    </svg>
  );
}

function MicIcon({ on }: { on: boolean }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      {on ? (
        <path
          d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.9V21h2v-3.1A7 7 0 0019 11h-2z"
          fill="currentColor"
        />
      ) : (
        <path
          d="M15 11V5a3 3 0 00-5.9-.7L15 10.2V11zM4.3 3L3 4.3l6 6V11a3 3 0 004.6 2.5l1.4 1.4A5 5 0 017 11H5a7 7 0 006 6.9V21h2v-3.1a7 7 0 003-1.2l3.7 3.6 1.3-1.3L4.3 3z"
          fill="currentColor"
        />
      )}
    </svg>
  );
}

export function PreJoin({ roomName, displayName = '', onJoin }: Props): JSX.Element {
  const [cameras, setCameras] = useState<Device[]>([]);
  const [microphones, setMicrophones] = useState<Device[]>([]);
  const [camera, setCamera] = useState<string>('');
  const [microphone, setMicrophone] = useState<string>('');
  const [cameraAvailable, setCameraAvailable] = useState(false);
  const [micAvailable, setMicAvailable] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [probing, setProbing] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  // O que existe e o que foi permitido. Roda uma vez; a prévia é de outro
  // efeito, para desligar a câmera soltar mesmo o dispositivo.
  useEffect(() => {
    let active = true;

    async function probe(): Promise<void> {
      const [video, audio] = await Promise.all([canUse({ video: true }), canUse({ audio: true })]);
      if (!active) return;

      let cams: Device[] = [];
      let mics: Device[] = [];
      try {
        // Enumerar depois de permitir: sem permissão os labels vêm vazios.
        const all = await navigator.mediaDevices.enumerateDevices();
        cams = all
          .filter((d) => d.kind === 'videoinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label }));
        mics = all
          .filter((d) => d.kind === 'audioinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label }));
      } catch {
        // Sem enumeração dá para entrar assim mesmo, só sem escolher aparelho.
      }
      if (!active) return;

      const hasCamera = video && cams.length > 0;
      const hasMic = audio && mics.length > 0;

      setCameras(cams);
      setMicrophones(mics);
      setCamera(cams[0]?.deviceId ?? '');
      setMicrophone(mics[0]?.deviceId ?? '');
      setCameraAvailable(hasCamera);
      setMicAvailable(hasMic);
      // Chega ligado o que dá para ligar; desligar é um clique, e fica visível
      // na prévia antes de entrar.
      setCameraOn(hasCamera);
      setMicOn(hasMic);
      setProbing(false);
    }

    void probe();
    return () => {
      active = false;
    };
  }, []);

  // Prévia viva só enquanto a câmera está ligada: desligar para o stream, e a
  // luz da webcam apaga de verdade.
  useEffect(() => {
    if (!cameraOn) {
      if (videoRef.current) videoRef.current.srcObject = null;
      return;
    }

    let active = true;
    let stream: MediaStream | null = null;

    navigator.mediaDevices
      .getUserMedia({ video: camera ? { deviceId: { exact: camera } } : true })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch((error: unknown) => {
        reportMediaError('camera', error);
        if (!active) return;
        setCameraAvailable(false);
        setCameraOn(false);
      });

    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn, camera]);

  const warning =
    probing || (cameraAvailable && micAvailable)
      ? null
      : !cameraAvailable && !micAvailable
        ? 'Sem acesso à câmera e ao microfone. Libere a permissão no navegador e recarregue, ou entre assim mesmo para assistir e ouvir.'
        : !cameraAvailable
          ? 'Sem acesso à câmera. Você entra sem vídeo — dá para ligar depois, já na reunião.'
          : 'Sem acesso ao microfone. Você entra sem áudio — dá para ligar depois, já na reunião.';

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#202124] p-6">
      <div className="w-full max-w-md">
        <p className="mb-1 text-sm text-[#9aa0a6]">Prestes a entrar</p>
        <h1 className="mb-6 text-2xl text-[#e8eaed]">{roomName}</h1>

        <div className="relative mb-4 aspect-video w-full overflow-hidden rounded-lg bg-black">
          {cameraOn ? (
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#3c4043]">
              {displayName && (
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#5f6368] text-xl text-[#e8eaed]">
                  {initials(displayName)}
                </span>
              )}
              <p className="text-sm text-[#9aa0a6]">Câmera desligada</p>
            </div>
          )}
        </div>

        {/* Câmera e microfone são opcionais e independentes: dá para entrar só
            ouvindo, só falando, ou dos dois jeitos. */}
        <div className="mb-5 flex justify-center gap-3">
          <Toggle
            label={micOn ? 'Desligar microfone' : 'Ligar microfone'}
            on={micOn}
            disabled={!micAvailable}
            onClick={() => setMicOn((v) => !v)}
          >
            <MicIcon on={micOn} />
          </Toggle>
          <Toggle
            label={cameraOn ? 'Desligar câmera' : 'Ligar câmera'}
            on={cameraOn}
            disabled={!cameraAvailable}
            onClick={() => setCameraOn((v) => !v)}
          >
            <CameraIcon on={cameraOn} />
          </Toggle>
        </div>

        {warning && <p className="mb-5 text-center text-sm text-[#9aa0a6]">{warning}</p>}

        <div className="mb-3">
          <label htmlFor="camera" className="mb-1 block text-sm text-[#9aa0a6]">
            Câmera
          </label>
          <select
            id="camera"
            value={camera}
            disabled={!cameraAvailable}
            onChange={(e) => setCamera(e.target.value)}
            className="w-full rounded-lg border border-[#5f6368] bg-[#3c4043] px-3 py-2 text-sm text-[#e8eaed] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none disabled:opacity-50"
          >
            {cameras.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mb-6">
          <label htmlFor="microphone" className="mb-1 block text-sm text-[#9aa0a6]">
            Microfone
          </label>
          <select
            id="microphone"
            value={microphone}
            disabled={!micAvailable}
            onChange={(e) => setMicrophone(e.target.value)}
            className="w-full rounded-lg border border-[#5f6368] bg-[#3c4043] px-3 py-2 text-sm text-[#e8eaed] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none disabled:opacity-50"
          >
            {microphones.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            onJoin({
              videoDeviceId: cameraOn && camera ? camera : null,
              audioDeviceId: micOn && microphone ? microphone : null,
            })
          }
          className="w-full rounded-full bg-[#8ab4f8] px-6 py-3 font-medium text-[#202124] transition hover:bg-[#aecbfa] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          Entrar na sala
        </button>

        <p className="mt-4 text-center text-xs text-[#5f6368]">
          Dá para trocar o microfone e a câmera depois, já dentro da reunião.
        </p>
      </div>
    </main>
  );
}
