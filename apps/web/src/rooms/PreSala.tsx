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

  if (semPermissao) {
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="mb-2 text-xl font-semibold text-slate-900">{nomeDaSala}</h1>
        <p className="mb-4 text-slate-600">
          Sem acesso à câmera e ao microfone. Libere a permissão no navegador e recarregue, ou
          entre apenas para assistir e ouvir.
        </p>
        <button
          onClick={() => onEntrar({ videoDeviceId: null, audioDeviceId: null })}
          className="rounded bg-slate-900 px-4 py-2 font-medium text-white"
        >
          Entrar só para assistir
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-4 text-xl font-semibold text-slate-900">{nomeDaSala}</h1>
      <video ref={videoRef} autoPlay muted playsInline className="mb-4 w-full rounded bg-slate-900" />
      <div className="mb-3">
        <label htmlFor="camera" className="mb-1 block text-sm text-slate-700">
          Câmera
        </label>
        <select
          id="camera"
          value={camera}
          onChange={(e) => setCamera(e.target.value)}
          className="w-full rounded border border-slate-300 px-3 py-2"
        >
          {cameras.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label}
            </option>
          ))}
        </select>
      </div>
      <div className="mb-5">
        <label htmlFor="microfone" className="mb-1 block text-sm text-slate-700">
          Microfone
        </label>
        <select
          id="microfone"
          value={microfone}
          onChange={(e) => setMicrofone(e.target.value)}
          className="w-full rounded border border-slate-300 px-3 py-2"
        >
          {microfones.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label}
            </option>
          ))}
        </select>
      </div>
      <button
        onClick={() => onEntrar({ videoDeviceId: camera, audioDeviceId: microfone })}
        className="w-full rounded bg-slate-900 px-4 py-2 font-medium text-white"
      >
        Entrar na sala
      </button>
    </main>
  );
}
