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
}));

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
    render(<BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Desligar microfone' }));
    expect(setMicrophoneEnabled).toHaveBeenCalledWith(false);
  });

  it('liga o microfone que está desligado', async () => {
    estado.mic = false;
    render(<BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ligar microfone' }));
    expect(setMicrophoneEnabled).toHaveBeenCalledWith(true);
  });

  it('alterna a câmera', async () => {
    render(<BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Desligar câmera' }));
    expect(setCameraEnabled).toHaveBeenCalledWith(false);
  });

  it('inicia o compartilhamento de tela', async () => {
    render(<BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Compartilhar tela' }));
    expect(setScreenShareEnabled).toHaveBeenCalledWith(true);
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

  it('sinaliza estado desligado para leitores de tela', () => {
    estado.mic = false;
    render(<BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Ligar microfone' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
