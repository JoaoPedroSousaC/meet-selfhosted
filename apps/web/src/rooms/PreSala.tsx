import { useEffect, useRef, useState, type JSX } from 'react';

export type DispositivosEscolhidos = {
  videoDeviceId: string | null;
  audioDeviceId: string | null;
};

type Props = {
  nomeDaSala: string;
  onEntrar: (dispositivos: DispositivosEscolhidos) => void;
};

type Dispositivo = { deviceId: string; label: string };

export function PreSala({ nomeDaSala, onEntrar }: Props): JSX.Element {
  const [cameras, setCameras] = useState<Dispositivo[]>([]);
  const [microfones, setMicrofones] = useState<Dispositivo[]>([]);
  const [camera, setCamera] = useState<string>('');
  const [microfone, setMicrofone] = useState<string>('');
  const [semPermissao, setSemPermissao] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let ativo = true;
    let streamAtual: MediaStream | null = null;

    async function preparar(): Promise<void> {
      try {
        // Pedir permissão antes de enumerar: sem isso os labels vêm vazios.
        streamAtual = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!ativo) return;
        if (videoRef.current) videoRef.current.srcObject = streamAtual;

        const todos = await navigator.mediaDevices.enumerateDevices();
        if (!ativo) return;

        const cams = todos
          .filter((d) => d.kind === 'videoinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label }));
        const mics = todos
          .filter((d) => d.kind === 'audioinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label }));

        setCameras(cams);
        setMicrofones(mics);
        setCamera(cams[0]?.deviceId ?? '');
        setMicrofone(mics[0]?.deviceId ?? '');
      } catch {
        if (ativo) setSemPermissao(true);
      }
    }

    void preparar();
    return () => {
      ativo = false;
      streamAtual?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#202124] p-6">
      <div className="w-full max-w-md">
        <p className="mb-1 text-sm text-[#9aa0a6]">Prestes a entrar</p>
        <h1 className="mb-6 text-2xl text-[#e8eaed]">{nomeDaSala}</h1>

        {semPermissao ? (
          <>
            <div className="mb-5 flex aspect-video items-center justify-center rounded-lg bg-[#3c4043] text-center text-sm text-[#9aa0a6]">
              <p className="max-w-xs px-6">
                Sem acesso à câmera e ao microfone. Libere a permissão no navegador e recarregue,
                ou entre apenas para assistir e ouvir.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEntrar({ videoDeviceId: null, audioDeviceId: null })}
              className="w-full rounded-full bg-[#8ab4f8] px-6 py-3 font-medium text-[#202124] transition hover:bg-[#aecbfa] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              Entrar só para assistir
            </button>
          </>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="mb-5 aspect-video w-full rounded-lg bg-black object-cover"
            />

            <div className="mb-3">
              <label htmlFor="camera" className="mb-1 block text-sm text-[#9aa0a6]">
                Câmera
              </label>
              <select
                id="camera"
                value={camera}
                onChange={(e) => setCamera(e.target.value)}
                className="w-full rounded-lg border border-[#5f6368] bg-[#3c4043] px-3 py-2 text-sm text-[#e8eaed] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
              >
                {cameras.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-6">
              <label htmlFor="microfone" className="mb-1 block text-sm text-[#9aa0a6]">
                Microfone
              </label>
              <select
                id="microfone"
                value={microfone}
                onChange={(e) => setMicrofone(e.target.value)}
                className="w-full rounded-lg border border-[#5f6368] bg-[#3c4043] px-3 py-2 text-sm text-[#e8eaed] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
              >
                {microfones.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => onEntrar({ videoDeviceId: camera, audioDeviceId: microfone })}
              className="w-full rounded-full bg-[#8ab4f8] px-6 py-3 font-medium text-[#202124] transition hover:bg-[#aecbfa] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              Entrar na sala
            </button>

            <p className="mt-4 text-center text-xs text-[#5f6368]">
              Dá para trocar o microfone e a câmera depois, já dentro da reunião.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
