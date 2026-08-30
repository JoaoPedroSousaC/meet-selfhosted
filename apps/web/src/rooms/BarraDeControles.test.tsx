import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BarraDeControles } from './BarraDeControles';

const setMicrophoneEnabled = vi.fn();
const setCameraEnabled = vi.fn();
const setScreenShareEnabled = vi.fn();
const disconnect = vi.fn();
const estado = { mic: true, cam: true, tela: false };

vi.mock('@livekit/components-react', () => ({
  useLocalParticipant: () => ({
    isMicrophoneEnabled: estado.mic,
    isCameraEnabled: estado.cam,
    isScreenShareEnabled: estado.tela,
    localParticipant: { setMicrophoneEnabled, setCameraEnabled, setScreenShareEnabled },
  }),
  useRoomContext: () => ({ disconnect }),
  useMediaDeviceSelect: () => ({
    devices: [{ deviceId: 'd1', label: 'Dispositivo', kind: 'audioinput' }],
    activeDeviceId: 'd1',
    setActiveMediaDevice: vi.fn(),
  }),
}));

function renderizar(chatAberto = false) {
  return render(
    <BarraDeControles onSair={vi.fn()} chatAberto={chatAberto} onAlternarChat={vi.fn()} />,
  );
}

beforeEach(() => {
  setMicrophoneEnabled.mockReset();
  setCameraEnabled.mockReset();
  setScreenShareEnabled.mockReset();
  disconnect.mockReset();
  estado.mic = true;
  estado.cam = true;
  estado.tela = false;
});

describe('BarraDeControles', () => {
  it('desliga o microfone que está ligado', async () => {
    renderizar();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar microfone' }));
    expect(setMicrophoneEnabled).toHaveBeenCalledWith(false);
  });

  it('liga o microfone que está desligado', async () => {
    estado.mic = false;
    renderizar();
    await userEvent.click(screen.getByRole('button', { name: 'Ligar microfone' }));
    expect(setMicrophoneEnabled).toHaveBeenCalledWith(true);
  });

  it('alterna a câmera', async () => {
    renderizar();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar câmera' }));
    expect(setCameraEnabled).toHaveBeenCalledWith(false);
  });

  it('oferece trocar microfone e câmera sem sair da chamada', async () => {
    renderizar();
    expect(screen.getByRole('button', { name: 'Trocar microfone' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trocar câmera' })).toBeInTheDocument();
  });

  it('apresenta a tela inteira com a superfície e o content hint certos', async () => {
    renderizar();
    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'A tela inteira' }));

    expect(setScreenShareEnabled).toHaveBeenCalledWith(true, {
      video: { displaySurface: 'monitor' },
      audio: false,
      systemAudio: 'exclude',
      // Tela mostra texto: nitidez importa mais que fluidez.
      contentHint: 'detail',
    });
  });

  it('usa content hint de movimento ao apresentar uma aba', async () => {
    renderizar();
    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Uma aba do navegador' }));

    const opcoes = setScreenShareEnabled.mock.calls[0]?.[1] as { contentHint: string };
    expect(opcoes.contentHint).toBe('motion');
  });

  it('para de apresentar quando já está compartilhando', async () => {
    estado.tela = true;
    renderizar();
    await userEvent.click(screen.getByRole('button', { name: 'Parar de apresentar' }));
    expect(setScreenShareEnabled).toHaveBeenCalledWith(false);
  });

  it('desconecta e avisa quem chamou ao sair', async () => {
    const onSair = vi.fn();
    render(<BarraDeControles onSair={onSair} chatAberto={false} onAlternarChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sair da reunião' }));
    expect(disconnect).toHaveBeenCalled();
    expect(onSair).toHaveBeenCalled();
  });

  it('alterna o chat', async () => {
    const onAlternarChat = vi.fn();
    render(
      <BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={onAlternarChat} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Abrir chat' }));
    expect(onAlternarChat).toHaveBeenCalled();
  });

  it('sinaliza microfone desligado para leitores de tela', () => {
    estado.mic = false;
    renderizar();
    expect(screen.getByRole('button', { name: 'Ligar microfone' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
