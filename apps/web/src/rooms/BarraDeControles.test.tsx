import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BarraDeControles } from './BarraDeControles';
import { decodificarReacao } from './reacoes';

const setMicrophoneEnabled = vi.fn();
const setCameraEnabled = vi.fn();
const setScreenShareEnabled = vi.fn();
const disconnect = vi.fn();
const enviarReacao = vi.fn();
const setAttributes = vi.fn();
const estado = { mic: true, cam: true, tela: false, atributos: {} as Record<string, string> };

vi.mock('@livekit/components-react', () => ({
  useLocalParticipant: () => ({
    isMicrophoneEnabled: estado.mic,
    isCameraEnabled: estado.cam,
    isScreenShareEnabled: estado.tela,
    localParticipant: {
      setMicrophoneEnabled,
      setCameraEnabled,
      setScreenShareEnabled,
      setAttributes,
      attributes: estado.atributos,
    },
  }),
  useRoomContext: () => ({ disconnect }),
  useDataChannel: () => ({ send: enviarReacao }),
}));

beforeEach(() => {
  setMicrophoneEnabled.mockReset();
  setCameraEnabled.mockReset();
  setScreenShareEnabled.mockReset();
  disconnect.mockReset();
  estado.mic = true;
  estado.cam = true;
  estado.tela = false;
  estado.atributos = {};
  enviarReacao.mockReset();
  setAttributes.mockReset();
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

  it('levanta a mão gravando o atributo', async () => {
    render(<BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Levantar a mão' }));
    expect(setAttributes).toHaveBeenCalledWith({ maoLevantada: '1' });
  });

  it('baixa a mão zerando o atributo', async () => {
    estado.atributos = { maoLevantada: '1' };
    render(<BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Baixar a mão' }));
    expect(setAttributes).toHaveBeenCalledWith({ maoLevantada: '' });
  });

  it('envia reação sem exigir entrega confiável', async () => {
    render(<BarraDeControles onSair={vi.fn()} chatAberto={false} onAlternarChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reagir com 👏' }));

    const [payload, opcoes] = enviarReacao.mock.calls[0] as [Uint8Array, { reliable: boolean }];
    expect(decodificarReacao(payload)).toBe('👏');
    // Reação é efêmera: perder uma é melhor que atrasar a fila do canal.
    expect(opcoes).toEqual({ reliable: false });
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
