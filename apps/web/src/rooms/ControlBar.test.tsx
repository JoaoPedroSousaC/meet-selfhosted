import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlBar } from './ControlBar';
import { screenShareResolution } from './mediaOptions';

const setMicrophoneEnabled = vi.fn();
const setCameraEnabled = vi.fn();
const setScreenShareEnabled = vi.fn();
const disconnect = vi.fn();
const state = { mic: true, cam: true, screen: false };

vi.mock('@livekit/components-react', () => ({
  useLocalParticipant: () => ({
    isMicrophoneEnabled: state.mic,
    isCameraEnabled: state.cam,
    isScreenShareEnabled: state.screen,
    localParticipant: { setMicrophoneEnabled, setCameraEnabled, setScreenShareEnabled },
  }),
  useRoomContext: () => ({ disconnect }),
  useMediaDeviceSelect: () => ({
    devices: [{ deviceId: 'd1', label: 'Dispositivo', kind: 'audioinput' }],
    activeDeviceId: 'd1',
    setActiveMediaDevice: vi.fn(),
  }),
}));

function renderComponent(extras: Partial<Parameters<typeof ControlBar>[0]> = {}) {
  return render(
    <ControlBar
      onLeave={vi.fn()}
      layout="auto"
      onLayoutChange={vi.fn()}
      chatOpen={false}
      unread={0}
      onToggleChat={vi.fn()}
      peopleOpen={false}
      onTogglePeople={vi.fn()}
      {...extras}
    />,
  );
}

beforeEach(() => {
  setMicrophoneEnabled.mockReset();
  setCameraEnabled.mockReset();
  setScreenShareEnabled.mockReset();
  disconnect.mockReset();
  state.mic = true;
  state.cam = true;
  state.screen = false;
});

describe('ControlBar', () => {
  it('desliga o microfone que está ligado', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar microfone' }));
    expect(setMicrophoneEnabled).toHaveBeenCalledWith(false);
  });

  it('liga o microfone que está desligado', async () => {
    state.mic = false;
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Ligar microfone' }));
    expect(setMicrophoneEnabled).toHaveBeenCalledWith(true);
  });

  it('alterna a câmera', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar câmera' }));
    expect(setCameraEnabled).toHaveBeenCalledWith(false);
  });

  it('oferece trocar microfone e câmera sem sair da chamada', async () => {
    renderComponent();
    expect(screen.getByRole('button', { name: 'Opções de áudio' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trocar câmera' })).toBeInTheDocument();
  });

  it('esconde a linha de áudio até alguém pedir por ela', () => {
    renderComponent();
    expect(screen.queryByRole('button', { name: /em uso/ })).not.toBeInTheDocument();
  });

  it('a seta do microfone abre a linha com microfone e saída de som', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Opções de áudio' }));

    expect(screen.getByRole('button', { name: /Trocar microfone, em uso/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Trocar alto-falante, em uso/ })).toBeInTheDocument();
  });

  it('fecha a linha de áudio ao clicar fora dela', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Opções de áudio' }));
    expect(screen.getByRole('button', { name: /Trocar microfone, em uso/ })).toBeInTheDocument();

    await userEvent.click(document.body);

    expect(screen.queryByRole('button', { name: /em uso/ })).not.toBeInTheDocument();
  });

  it('fecha a linha dois segundos depois que o mouse sai', () => {
    vi.useFakeTimers();
    try {
      renderComponent();
      fireEvent.click(screen.getByRole('button', { name: 'Opções de áudio' }));
      fireEvent.mouseLeave(document.getElementById('linha-de-audio') as HTMLElement);

      act(() => void vi.advanceTimersByTime(2000));

      expect(screen.queryByRole('button', { name: /em uso/ })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('não fecha se o mouse voltar antes dos dois segundos', () => {
    vi.useFakeTimers();
    try {
      renderComponent();
      fireEvent.click(screen.getByRole('button', { name: 'Opções de áudio' }));
      const linha = document.getElementById('linha-de-audio') as HTMLElement;

      fireEvent.mouseLeave(linha);
      act(() => void vi.advanceTimersByTime(1500));
      fireEvent.mouseEnter(linha);
      act(() => void vi.advanceTimersByTime(2000));

      expect(screen.getByRole('button', { name: /Trocar microfone, em uso/ })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a mesma seta fecha a linha de áudio', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Opções de áudio' }));
    await userEvent.click(screen.getByRole('button', { name: 'Opções de áudio' }));

    expect(screen.queryByRole('button', { name: /em uso/ })).not.toBeInTheDocument();
  });

  it('apresenta a tela inteira com a superfície e o content hint certos', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'A tela inteira' }));

    const [enabled, options] = setScreenShareEnabled.mock.calls[0] as [
      boolean,
      {
        video: { displaySurface: string };
        resolution: { width: number; height: number };
        audio: boolean;
        systemAudio: string;
        contentHint: string;
        selfBrowserSurface: string;
      },
    ];

    expect(enabled).toBe(true);
    expect(options.video).toEqual({ displaySurface: 'monitor' });
    // Resolução da tela do apresentador, não o 1080p do padrão do navegador —
    // reduzir antes de codificar é o que tirava a definição do texto.
    expect(options.resolution).toEqual(screenShareResolution());
    expect(options.audio).toBe(false);
    expect(options.systemAudio).toBe('exclude');
    // Tela mostra texto: nitidez importa mais que fluidez.
    expect(options.contentHint).toBe('detail');
    // A própria aba sai do seletor do navegador.
    expect(options.selfBrowserSurface).toBe('exclude');
  });

  it('usa content hint de movimento ao apresentar uma aba', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Uma aba do navegador' }));

    const options = setScreenShareEnabled.mock.calls[0]?.[1] as { contentHint: string };
    expect(options.contentHint).toBe('motion');
  });

  it('para de apresentar quando já está compartilhando', async () => {
    state.screen = true;
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Parar de apresentar' }));
    expect(setScreenShareEnabled).toHaveBeenCalledWith(false);
  });

  it('desconecta e avisa quem chamou ao sair', async () => {
    const onLeave = vi.fn();
    renderComponent({ onLeave });
    await userEvent.click(screen.getByRole('button', { name: 'Sair da reunião' }));
    expect(disconnect).toHaveBeenCalled();
    expect(onLeave).toHaveBeenCalled();
  });

  it('alterna o chat', async () => {
    const onToggleChat = vi.fn();
    renderComponent({ onToggleChat });
    await userEvent.click(screen.getByRole('button', { name: 'Abrir chat' }));
    expect(onToggleChat).toHaveBeenCalled();
  });

  it('mostra o contador de mensagens não lidas', () => {
    renderComponent({ unread: 3 });
    expect(
      screen.getByRole('button', { name: 'Abrir chat, 3 mensagens novas' }),
    ).toBeInTheDocument();
  });

  it('usa o singular para uma mensagem', () => {
    renderComponent({ unread: 1 });
    expect(screen.getByRole('button', { name: 'Abrir chat, 1 mensagem nova' })).toBeInTheDocument();
  });

  it('não conta não lidas com o chat aberto', () => {
    renderComponent({ unread: 3, chatOpen: true });
    expect(screen.getByRole('button', { name: 'Fechar chat' })).toBeInTheDocument();
  });

  it('abre o painel de pessoas', async () => {
    const onTogglePeople = vi.fn();
    renderComponent({ onTogglePeople });
    await userEvent.click(screen.getByRole('button', { name: 'Abrir pessoas' }));
    expect(onTogglePeople).toHaveBeenCalled();
  });

  it('sinaliza microfone desligado para leitores de tela', () => {
    state.mic = false;
    renderComponent();
    expect(screen.getByRole('button', { name: 'Ligar microfone' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
