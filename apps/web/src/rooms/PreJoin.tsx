import { useEffect, useRef, useState, type JSX } from 'react';

export type SelectedDevices = {
  videoDeviceId: string | null;
  audioDeviceId: string | null;
};

type Props = {
  roomName: string;
  onJoin: (devices: SelectedDevices) => void;
};

type Device = { deviceId: string; label: string };

export function PreJoin({ roomName, onJoin }: Props): JSX.Element {
  const [cameras, setCameras] = useState<Device[]>([]);
  const [microphones, setMicrophones] = useState<Device[]>([]);
  const [camera, setCamera] = useState<string>('');
  const [microphone, setMicrophone] = useState<string>('');
  const [noPermission, setNoPermission] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let active = true;
    let currentStream: MediaStream | null = null;

    async function prepare(): Promise<void> {
      try {
        // Pedir permissão antes de enumerar: sem isso os labels vêm vazios.
        currentStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!active) return;
        if (videoRef.current) videoRef.current.srcObject = currentStream;

        const all = await navigator.mediaDevices.enumerateDevices();
        if (!active) return;

        const cams = all
          .filter((d) => d.kind === 'videoinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label }));
        const mics = all
          .filter((d) => d.kind === 'audioinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label }));

        setCameras(cams);
        setMicrophones(mics);
        setCamera(cams[0]?.deviceId ?? '');
        setMicrophone(mics[0]?.deviceId ?? '');
      } catch {
        if (active) setNoPermission(true);
      }
    }

    void prepare();
    return () => {
      active = false;
      currentStream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#202124] p-6">
      <div className="w-full max-w-md">
        <p className="mb-1 text-sm text-[#9aa0a6]">Prestes a entrar</p>
        <h1 className="mb-6 text-2xl text-[#e8eaed]">{roomName}</h1>

        {noPermission ? (
          <>
            <div className="mb-5 flex aspect-video items-center justify-center rounded-lg bg-[#3c4043] text-center text-sm text-[#9aa0a6]">
              <p className="max-w-xs px-6">
                Sem acesso à câmera e ao microfone. Libere a permissão no navegador e recarregue, ou
                entre apenas para assistir e ouvir.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onJoin({ videoDeviceId: null, audioDeviceId: null })}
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
              <label htmlFor="microphone" className="mb-1 block text-sm text-[#9aa0a6]">
                Microfone
              </label>
              <select
                id="microphone"
                value={microphone}
                onChange={(e) => setMicrophone(e.target.value)}
                className="w-full rounded-lg border border-[#5f6368] bg-[#3c4043] px-3 py-2 text-sm text-[#e8eaed] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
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
              onClick={() => onJoin({ videoDeviceId: camera, audioDeviceId: microphone })}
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
