import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PreJoin } from './PreJoin';

const devices = [
  { deviceId: 'cam1', kind: 'videoinput', label: 'Webcam integrada' },
  { deviceId: 'cam2', kind: 'videoinput', label: 'Webcam USB' },
  { deviceId: 'mic1', kind: 'audioinput', label: 'Microfone do headset' },
];

/** getUserMedia é pedido em separado para vídeo e áudio; o mock responde por tipo. */
function mockMedia({
  video = true,
  audio = true,
  list = devices,
}: { video?: boolean; audio?: boolean; list?: typeof devices } = {}): void {
  const denied = (): Error => {
    const e = new Error('Permission denied');
    e.name = 'NotAllowedError';
    return e;
  };

  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockImplementation((constraints: MediaStreamConstraints) => {
        const wantsVideo = constraints.video !== undefined && constraints.video !== false;
        if (wantsVideo && !video) return Promise.reject(denied());
        if (!wantsVideo && !audio) return Promise.reject(denied());
        return Promise.resolve({ getTracks: () => [] });
      }),
      enumerateDevices: vi.fn().mockResolvedValue(list),
    },
  });
}

beforeEach(() => {
  // Substituir só mediaDevices: espalhar `navigator` inteiro não copia os
  // getters do host object e o stub sai incompleto.
  mockMedia();
});

async function ready(): Promise<void> {
  await screen.findByRole('option', { name: 'Webcam USB' });
}

describe('PreJoin', () => {
  it('lista as câmeras e microfones encontrados', async () => {
    render(<PreJoin roomName="Daily" onJoin={vi.fn()} />);
    expect(await screen.findByRole('option', { name: 'Webcam USB' })).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: 'Microfone do headset' })).toBeInTheDocument();
  });

  it('entra com os dispositivos escolhidos', async () => {
    const onJoin = vi.fn();
    render(<PreJoin roomName="Daily" onJoin={onJoin} />);

    await ready();
    await userEvent.selectOptions(screen.getByLabelText('Câmera'), 'cam2');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));

    await waitFor(() => {
      expect(onJoin).toHaveBeenCalledWith({ videoDeviceId: 'cam2', audioDeviceId: 'mic1' });
    });
  });

  it('chega com câmera e microfone ligados', async () => {
    render(<PreJoin roomName="Daily" onJoin={vi.fn()} />);
    await ready();

    expect(screen.getByRole('button', { name: 'Desligar câmera' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desligar microfone' })).toBeInTheDocument();
  });

  // Câmera é opcional: dá para entrar sem ela sem perder o microfone.
  it('entra sem câmera quando ela é desligada', async () => {
    const onJoin = vi.fn();
    render(<PreJoin roomName="Daily" onJoin={onJoin} />);

    await ready();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar câmera' }));
    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));

    expect(onJoin).toHaveBeenCalledWith({ videoDeviceId: null, audioDeviceId: 'mic1' });
  });

  // Microfone também é opcional, e independente da câmera.
  it('entra sem microfone quando ele é desligado', async () => {
    const onJoin = vi.fn();
    render(<PreJoin roomName="Daily" onJoin={onJoin} />);

    await ready();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar microfone' }));
    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));

    expect(onJoin).toHaveBeenCalledWith({ videoDeviceId: 'cam1', audioDeviceId: null });
  });

  it('entra sem nenhum dos dois quando ambos são desligados', async () => {
    const onJoin = vi.fn();
    render(<PreJoin roomName="Daily" onJoin={onJoin} />);

    await ready();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar câmera' }));
    await userEvent.click(screen.getByRole('button', { name: 'Desligar microfone' }));
    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));

    expect(onJoin).toHaveBeenCalledWith({ videoDeviceId: null, audioDeviceId: null });
  });

  it('desligar a câmera troca a prévia pelas iniciais', async () => {
    render(<PreJoin roomName="Daily" onJoin={vi.fn()} />);

    await ready();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar câmera' }));

    expect(screen.getByText(/Câmera desligada/)).toBeInTheDocument();
  });

  it('dá para religar a câmera depois de desligar', async () => {
    render(<PreJoin roomName="Daily" onJoin={vi.fn()} />);

    await ready();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar câmera' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ligar câmera' }));

    expect(screen.getByRole('button', { name: 'Desligar câmera' })).toBeInTheDocument();
  });

  // Permissão negada só para a câmera não pode levar o microfone junto: eram
  // pedidos no mesmo getUserMedia, e negar a câmera derrubava os dois.
  it('mantém o microfone quando só a câmera é negada', async () => {
    mockMedia({ video: false });
    const onJoin = vi.fn();
    render(<PreJoin roomName="Daily" onJoin={onJoin} />);

    await screen.findByRole('option', { name: 'Microfone do headset' });
    expect(screen.getByRole('button', { name: 'Ligar câmera' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Desligar microfone' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));
    expect(onJoin).toHaveBeenCalledWith({ videoDeviceId: null, audioDeviceId: 'mic1' });
  });

  it('mantém a câmera quando só o microfone é negado', async () => {
    mockMedia({ audio: false });
    const onJoin = vi.fn();
    render(<PreJoin roomName="Daily" onJoin={onJoin} />);

    await ready();
    expect(screen.getByRole('button', { name: 'Ligar microfone' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));
    expect(onJoin).toHaveBeenCalledWith({ videoDeviceId: 'cam1', audioDeviceId: null });
  });

  it('deixa entrar como ouvinte quando os dois são negados', async () => {
    mockMedia({ video: false, audio: false });
    const onJoin = vi.fn();
    render(<PreJoin roomName="Daily" onJoin={onJoin} />);

    expect(await screen.findByText(/Sem acesso à câmera e ao microfone/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));
    expect(onJoin).toHaveBeenCalledWith({ videoDeviceId: null, audioDeviceId: null });
  });

  it('lida com máquina sem webcam nenhuma', async () => {
    mockMedia({ video: false, list: devices.filter((d) => d.kind === 'audioinput') });
    const onJoin = vi.fn();
    render(<PreJoin roomName="Daily" onJoin={onJoin} />);

    await screen.findByRole('option', { name: 'Microfone do headset' });
    expect(screen.getByRole('button', { name: 'Ligar câmera' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));
    expect(onJoin).toHaveBeenCalledWith({ videoDeviceId: null, audioDeviceId: 'mic1' });
  });
});
