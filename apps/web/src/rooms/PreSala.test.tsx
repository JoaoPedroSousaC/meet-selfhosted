import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PreSala } from './PreSala';

const dispositivos = [
  { deviceId: 'cam1', kind: 'videoinput', label: 'Webcam integrada' },
  { deviceId: 'cam2', kind: 'videoinput', label: 'Webcam USB' },
  { deviceId: 'mic1', kind: 'audioinput', label: 'Microfone do headset' },
];

beforeEach(() => {
  // Substituir só mediaDevices: espalhar `navigator` inteiro não copia os
  // getters do host object e o stub sai incompleto.
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [] }),
      enumerateDevices: vi.fn().mockResolvedValue(dispositivos),
    },
  });
});

describe('PreSala', () => {
  it('lista as câmeras e microfones encontrados', async () => {
    render(<PreSala nomeDaSala="Daily" onEntrar={vi.fn()} />);
    expect(await screen.findByRole('option', { name: 'Webcam USB' })).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: 'Microfone do headset' })).toBeInTheDocument();
  });

  it('entra com os dispositivos escolhidos', async () => {
    const onEntrar = vi.fn();
    render(<PreSala nomeDaSala="Daily" onEntrar={onEntrar} />);

    await screen.findByRole('option', { name: 'Webcam USB' });
    await userEvent.selectOptions(screen.getByLabelText('Câmera'), 'cam2');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar na sala' }));

    await waitFor(() => {
      expect(onEntrar).toHaveBeenCalledWith({ videoDeviceId: 'cam2', audioDeviceId: 'mic1' });
    });
  });

  it('deixa entrar como ouvinte quando a permissão é negada', async () => {
    const negada = new Error('Permission denied');
    negada.name = 'NotAllowedError';
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValue(negada);

    const onEntrar = vi.fn();
    render(<PreSala nomeDaSala="Daily" onEntrar={onEntrar} />);

    expect(await screen.findByText(/Sem acesso à câmera e ao microfone/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Entrar só para assistir' }));
    expect(onEntrar).toHaveBeenCalledWith({ videoDeviceId: null, audioDeviceId: null });
  });
});
