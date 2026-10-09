import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlBar } from './ControlBar';
import { screenShareResolution } from './mediaOptions';

const setMicrophoneEnabled = vi.fn();
const setCameraEnabled = vi.fn();
const setScreenShareEnabled = vi.fn();
const setDevice = vi.fn();
const disconnect = vi.fn();
const playTestSound = vi.fn();

type Kind = 'audioinput' | 'videoinput' | 'audiooutput';
const state = {
  mic: true,
  cam: true,
  screen: false,
  devices: {} as Record<Kind, MediaDeviceInfo[]>,
  active: {} as Record<Kind, string>,
  fullscreen: null as Element | null,
};

function devices(kind: Kind, ...labels: string[]): MediaDeviceInfo[] {
  return labels.map(
    (label, i) => ({ deviceId: `${kind}-${i + 1}`, label, kind }) as MediaDeviceInfo,
  );
}

vi.mock('@livekit/components-react', () => ({
  useLocalParticipant: () => ({
    isMicrophoneEnabled: state.mic,
    isCameraEnabled: state.cam,
    isScreenShareEnabled: state.screen,
    localParticipant: {
      setMicrophoneEnabled,
      setCameraEnabled,
      setScreenShareEnabled,
      getTrackPublication: () => undefined,
    },
  }),
  useRoomContext: () => ({ disconnect }),
  useMediaDeviceSelect: ({ kind }: { kind: Kind }) => ({
    devices: state.devices[kind] ?? [],
    activeDeviceId: state.active[kind] ?? '',
    setActiveMediaDevice: (id: string) => setDevice(kind, id),
  }),
  useMultibandTrackVolume: () => [0],
}));

vi.mock('./sounds', () => ({ playTestSound: (id: string) => playTestSound(id) }));

function renderComponent(extras: Partial<Parameters<typeof ControlBar>[0]> = {}) {
  return render(
    <ControlBar
      roomName="Planejamento semanal"
      onLeave={vi.fn()}
      layout="auto"
      onLayoutChange={vi.fn()}
      chatOpen={false}
      unread={0}
      onToggleChat={vi.fn()}
      peopleOpen={false}
      peopleCount={3}
      onTogglePeople={vi.fn()}
      {...extras}
    />,
  );
}

function setMediaDevices(value: object | undefined): void {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value });
}

beforeEach(() => {
  for (const fn of [
    setMicrophoneEnabled,
    setCameraEnabled,
    setScreenShareEnabled,
    setDevice,
    disconnect,
    playTestSound,
  ]) {
    fn.mockReset();
  }
  state.mic = true;
  state.cam = true;
  state.screen = false;
  state.devices = {
    audioinput: devices('audioinput', 'Microfone do headset', 'Microfone interno'),
    videoinput: devices('videoinput', 'FaceTime HD Camera', 'Logitech C920'),
    audiooutput: devices('audiooutput', 'Alto-falantes internos', 'Fone Bluetooth'),
  };
  state.active = {
    audioinput: 'audioinput-1',
    videoinput: 'videoinput-1',
    audiooutput: 'audiooutput-1',
  };
  // Navegador de computador: sabe capturar a tela.
  setMediaDevices({ getDisplayMedia: vi.fn() });
});

afterEach(() => {
  setMediaDevices(undefined);
});

describe('ControlBar — microfone e câmera', () => {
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

  it('sinaliza microfone desligado para leitores de tela', () => {
    state.mic = false;
    renderComponent();
    expect(screen.getByRole('button', { name: 'Ligar microfone' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('alterna a câmera', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar câmera' }));
    expect(setCameraEnabled).toHaveBeenCalledWith(false);
  });
});

describe('ControlBar — áudio', () => {
  const openAudio = () =>
    userEvent.click(screen.getByRole('button', { name: 'Escolher microfone e saída de som' }));

  it('esconde as opções de áudio até alguém pedir por elas', () => {
    renderComponent();
    expect(screen.queryByRole('menu', { name: 'Áudio' })).not.toBeInTheDocument();
  });

  it('a seta do microfone abre o áudio com microfone e saída de som', async () => {
    renderComponent();
    await openAudio();

    const menu = screen.getByRole('menu', { name: 'Áudio' });
    const mics = within(menu).getByRole('group', { name: 'Microfone' });
    const outputs = within(menu).getByRole('group', { name: 'Saída de som' });
    expect(
      within(mics).getByRole('menuitemradio', { name: 'Microfone interno' }),
    ).toBeInTheDocument();
    expect(
      within(outputs).getByRole('menuitemradio', { name: 'Fone Bluetooth' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Escolher microfone e saída de som' }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('troca o microfone e continua aberto, para o medidor mostrar a entrada nova', async () => {
    renderComponent();
    await openAudio();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Microfone interno' }));

    expect(setDevice).toHaveBeenCalledWith('audioinput', 'audioinput-2');
    expect(screen.getByRole('meter', { name: 'Nível do microfone' })).toBeInTheDocument();
  });

  it('troca a saída de som', async () => {
    renderComponent();
    await openAudio();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Fone Bluetooth' }));

    expect(setDevice).toHaveBeenCalledWith('audiooutput', 'audiooutput-2');
  });

  it('sem saídas listadas mostra só o microfone', async () => {
    state.devices.audiooutput = [];
    renderComponent();
    await openAudio();

    expect(screen.queryByRole('group', { name: 'Saída de som' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Testar som' })).not.toBeInTheDocument();
  });

  it('testa o som na saída escolhida', async () => {
    state.active.audiooutput = 'audiooutput-2';
    renderComponent();
    await openAudio();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Testar som' }));

    expect(playTestSound).toHaveBeenCalledWith('audiooutput-2');
  });

  it('fecha ao tocar fora', async () => {
    renderComponent();
    await openAudio();

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole('menu', { name: 'Áudio' })).not.toBeInTheDocument();
  });

  it('a mesma seta fecha o áudio', async () => {
    renderComponent();
    await openAudio();
    await openAudio();

    expect(screen.queryByRole('menu', { name: 'Áudio' })).not.toBeInTheDocument();
  });

  it('fecha com Escape', async () => {
    renderComponent();
    await openAudio();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menu', { name: 'Áudio' })).not.toBeInTheDocument();
  });

  it('fecha dois segundos depois que o mouse sai', () => {
    vi.useFakeTimers();
    try {
      renderComponent();
      fireEvent.click(screen.getByRole('button', { name: 'Escolher microfone e saída de som' }));
      fireEvent.mouseLeave(screen.getByRole('menu', { name: 'Áudio' }));

      act(() => void vi.advanceTimersByTime(2000));

      expect(screen.queryByRole('menu', { name: 'Áudio' })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('não fecha se o mouse voltar antes dos dois segundos', () => {
    vi.useFakeTimers();
    try {
      renderComponent();
      fireEvent.click(screen.getByRole('button', { name: 'Escolher microfone e saída de som' }));
      const menu = screen.getByRole('menu', { name: 'Áudio' });

      fireEvent.mouseLeave(menu);
      act(() => void vi.advanceTimersByTime(1500));
      fireEvent.mouseEnter(menu);
      act(() => void vi.advanceTimersByTime(2000));

      expect(screen.getByRole('menu', { name: 'Áudio' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('ControlBar — câmera', () => {
  it('a seta da câmera lista as câmeras e troca sem sair da chamada', async () => {
    renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Escolher câmera' }));

    const menu = screen.getByRole('menu', { name: 'Câmera' });
    expect(within(menu).getByRole('menuitemradio', { name: 'FaceTime HD Camera' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await userEvent.click(within(menu).getByRole('menuitemradio', { name: 'Logitech C920' }));

    expect(setDevice).toHaveBeenCalledWith('videoinput', 'videoinput-2');
  });

  it('abrir a câmera fecha o áudio: um menu de cada vez', async () => {
    renderComponent();
    await userEvent.click(
      screen.getByRole('button', { name: 'Escolher microfone e saída de som' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Escolher câmera' }));

    expect(screen.queryByRole('menu', { name: 'Áudio' })).not.toBeInTheDocument();
    expect(screen.getByRole('menu', { name: 'Câmera' })).toBeInTheDocument();
  });
});

describe('ControlBar — mais opções', () => {
  const openMore = () => userEvent.click(screen.getByRole('button', { name: 'Mais opções' }));

  afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenEnabled');
    Reflect.deleteProperty(document, 'fullscreenElement');
  });

  function supportFullscreen(): {
    request: ReturnType<typeof vi.fn>;
    exit: ReturnType<typeof vi.fn>;
  } {
    const request = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => state.fullscreen,
    });
    document.documentElement.requestFullscreen = request;
    document.exitFullscreen = exit;
    state.fullscreen = null;
    return { request, exit };
  }

  it('o layout saiu da barra e foi para mais opções', () => {
    renderComponent();
    expect(screen.queryByRole('button', { name: 'Mudar layout' })).not.toBeInTheDocument();
  });

  it('lista os layouts com o atual marcado', async () => {
    renderComponent({ layout: 'grid' });
    await openMore();

    const layouts = within(screen.getByRole('menu', { name: 'Mais opções' })).getByRole('group', {
      name: 'Layout',
    });
    expect(within(layouts).getByRole('menuitemradio', { name: 'Mosaico' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('troca o layout e fecha', async () => {
    const onLayoutChange = vi.fn();
    renderComponent({ onLayoutChange });
    await openMore();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Destaque' }));

    expect(onLayoutChange).toHaveBeenCalledWith('spotlight');
    expect(screen.queryByRole('menu', { name: 'Mais opções' })).not.toBeInTheDocument();
  });

  it('põe a reunião em tela cheia', async () => {
    const { request } = supportFullscreen();
    renderComponent();
    await openMore();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Tela cheia' }));

    expect(request).toHaveBeenCalled();
  });

  it('em tela cheia o rótulo vira sair, e sai', async () => {
    const { exit } = supportFullscreen();
    renderComponent();
    act(() => {
      state.fullscreen = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    await openMore();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sair da tela cheia' }));

    expect(exit).toHaveBeenCalled();
  });

  it('sem suporte a tela cheia, a opção não aparece', async () => {
    renderComponent();
    await openMore();
    expect(screen.queryByRole('menuitem', { name: /tela cheia/i })).not.toBeInTheDocument();
  });

  it('fecha ao tocar fora', async () => {
    renderComponent();
    await openMore();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu', { name: 'Mais opções' })).not.toBeInTheDocument();
  });
});

describe('ControlBar — apresentar', () => {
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

  it('sem getDisplayMedia não oferece apresentar', () => {
    setMediaDevices({ getUserMedia: vi.fn() });
    renderComponent();
    expect(screen.queryByRole('button', { name: 'Apresentar agora' })).not.toBeInTheDocument();
  });
});

describe('ControlBar — rodapé', () => {
  it('mostra o nome da sala e a hora', () => {
    renderComponent();
    expect(screen.getByText('Planejamento semanal')).toBeInTheDocument();
    expect(screen.getByText(/^\d{2}:\d{2}$/)).toBeInTheDocument();
  });

  it('desconecta e avisa quem chamou ao sair', async () => {
    const onLeave = vi.fn();
    renderComponent({ onLeave });
    await userEvent.click(screen.getByRole('button', { name: 'Sair da reunião' }));
    expect(disconnect).toHaveBeenCalled();
    expect(onLeave).toHaveBeenCalled();
  });

  it('abre o painel de pessoas, dizendo quantas são', async () => {
    const onTogglePeople = vi.fn();
    renderComponent({ onTogglePeople });
    await userEvent.click(screen.getByRole('button', { name: 'Abrir pessoas, 3 na reunião' }));
    expect(onTogglePeople).toHaveBeenCalled();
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
    expect(screen.getByRole('button', { name: 'Fechar chat' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
