import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PhoneCall } from './PhoneCall';

const setMicrophoneEnabled = vi.fn();
const setCameraEnabled = vi.fn();
const setScreenShareEnabled = vi.fn();
const setDevice = vi.fn();
const disconnect = vi.fn();
const restartTrack = vi.fn();

type Kind = 'audioinput' | 'videoinput' | 'audiooutput';
const state = {
  mic: true,
  cam: true,
  devices: {} as Record<Kind, MediaDeviceInfo[]>,
  active: {} as Record<Kind, string>,
};
// Para que lado a câmera no ar aponta: é o que o navegador responde depois
// de reiniciar a track.
const live = { facing: 'user' };

function devices(kind: Kind, ...labels: string[]): MediaDeviceInfo[] {
  return labels.map(
    (label, i) => ({ deviceId: `${kind}-${i + 1}`, label, kind }) as MediaDeviceInfo,
  );
}

const cameraPublication = {
  videoTrack: {
    restartTrack,
    mediaStreamTrack: { getSettings: () => ({ facingMode: live.facing }), label: '' },
  },
};

vi.mock('@livekit/components-react', () => ({
  useLocalParticipant: () => ({
    isMicrophoneEnabled: state.mic,
    isCameraEnabled: state.cam,
    isScreenShareEnabled: false,
    localParticipant: {
      setMicrophoneEnabled,
      setCameraEnabled,
      setScreenShareEnabled,
      getTrackPublication: (source: string) =>
        source === 'camera' && state.cam ? cameraPublication : undefined,
    },
  }),
  useRoomContext: () => ({ disconnect }),
  useMediaDeviceSelect: ({ kind }: { kind: Kind }) => ({
    devices: state.devices[kind] ?? [],
    activeDeviceId: state.active[kind] ?? '',
    setActiveMediaDevice: (id: string) => setDevice(kind, id),
  }),
  useMultibandTrackVolume: () => [0.3],
}));

type Props = Parameters<typeof PhoneCall>[0];

function renderPhone(extras: Partial<Props> = {}): Props {
  const props: Props = {
    roomName: 'Planejamento semanal',
    onLeave: vi.fn(),
    layout: 'auto',
    onLayoutChange: vi.fn(),
    chatOpen: false,
    unread: 0,
    onToggleChat: vi.fn(),
    peopleOpen: false,
    peopleCount: 3,
    onTogglePeople: vi.fn(),
    onOpenPeople: vi.fn(),
    children: <div>grade de vídeo</div>,
    ...extras,
  };
  render(<PhoneCall {...props} />);
  return props;
}

const MORE = 'Mais opções: aparelhos, layout e pessoas';

async function openOptions(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole('button', { name: MORE }));
  return screen.getByRole('dialog', { name: 'Áudio e vídeo' });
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
  ]) {
    fn.mockReset();
  }
  restartTrack.mockReset().mockImplementation(async ({ facingMode }: { facingMode: string }) => {
    live.facing = facingMode;
  });
  live.facing = 'user';
  state.mic = true;
  state.cam = true;
  state.devices = {
    audioinput: devices('audioinput', 'Microfone do aparelho', 'AirPods Pro'),
    videoinput: devices('videoinput', 'Câmera frontal', 'Câmera traseira'),
    // O iPhone não lista saída de som nenhuma.
    audiooutput: [],
  };
  state.active = { audioinput: 'audioinput-1', videoinput: 'videoinput-1', audiooutput: '' };
  // Navegador de celular: não sabe capturar a tela.
  setMediaDevices({ getUserMedia: vi.fn() });
});

afterEach(() => {
  setMediaDevices(undefined);
  vi.useRealTimers();
});

describe('PhoneCall — barra de baixo', () => {
  it('cabe na tela com cinco botões: microfone, câmera, mensagens, mais opções e sair', () => {
    renderPhone();

    const bar = screen.getByRole('contentinfo');
    expect(
      within(bar)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Desligar microfone', 'Desligar câmera', 'Abrir chat', MORE, 'Sair da reunião']);
  });

  it('apresentar, layout e pessoas não estão na barra', () => {
    renderPhone();
    expect(screen.queryByRole('button', { name: 'Apresentar agora' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mudar layout' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Abrir pessoas/ })).not.toBeInTheDocument();
  });

  it('mostra as mensagens não lidas e abre o chat', async () => {
    const { onToggleChat } = renderPhone({ unread: 2 });
    await userEvent.click(screen.getByRole('button', { name: 'Abrir chat, 2 mensagens novas' }));
    expect(onToggleChat).toHaveBeenCalled();
  });

  it('liga e desliga o microfone', async () => {
    renderPhone();
    await userEvent.click(screen.getByRole('button', { name: 'Desligar microfone' }));
    expect(setMicrophoneEnabled).toHaveBeenCalledWith(false);
  });

  it('sai da reunião', async () => {
    const { onLeave } = renderPhone();
    await userEvent.click(screen.getByRole('button', { name: 'Sair da reunião' }));
    expect(disconnect).toHaveBeenCalled();
    expect(onLeave).toHaveBeenCalled();
  });
});

describe('PhoneCall — topo', () => {
  it('mostra a sala e quantas pessoas estão nela', () => {
    renderPhone();
    expect(screen.getByText('Planejamento semanal')).toBeInTheDocument();
    expect(screen.getByText(/^3 pessoas · \d{2}:\d{2}$/)).toBeInTheDocument();
  });

  it('o botão de som abre o painel de opções', async () => {
    renderPhone();
    await userEvent.click(
      screen.getByRole('button', { name: 'Escolher microfone e saída de som' }),
    );
    expect(screen.getByRole('dialog', { name: 'Áudio e vídeo' })).toBeInTheDocument();
  });

  it('vira para a câmera traseira e avisa', async () => {
    renderPhone();
    await userEvent.click(screen.getByRole('button', { name: 'Usar a câmera traseira' }));

    expect(restartTrack).toHaveBeenCalledWith({ facingMode: 'environment' });
    expect(await screen.findByRole('status')).toHaveTextContent('Usando a câmera traseira');
    expect(screen.getByRole('button', { name: 'Usar a câmera frontal' })).toBeInTheDocument();
  });

  it('o aviso some sozinho', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPhone();
    await user.click(screen.getByRole('button', { name: 'Usar a câmera traseira' }));
    expect(await screen.findByText('Usando a câmera traseira')).toBeInTheDocument();

    act(() => void vi.advanceTimersByTime(3000));

    expect(screen.queryByText('Usando a câmera traseira')).not.toBeInTheDocument();
  });

  it('avisa quando a câmera não deixa trocar', async () => {
    restartTrack.mockRejectedValue(new Error('NotReadableError'));
    renderPhone();
    await userEvent.click(screen.getByRole('button', { name: 'Usar a câmera traseira' }));

    expect(await screen.findByText('Não foi possível trocar de câmera')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Usar a câmera traseira' })).toBeInTheDocument();
  });

  it('com a câmera desligada o botão de virar fica desabilitado', () => {
    state.cam = false;
    renderPhone();
    expect(screen.getByRole('button', { name: 'Usar a câmera traseira' })).toBeDisabled();
  });

  it('sem câmera frontal e traseira não oferece virar', () => {
    state.devices.videoinput = devices('videoinput', 'Logitech C920');
    renderPhone();
    expect(screen.queryByRole('button', { name: /Usar a câmera/ })).not.toBeInTheDocument();
  });
});

describe('PhoneCall — painel de opções', () => {
  it('abre pelo botão de mais opções, que diz estar aberto', async () => {
    renderPhone();
    await openOptions();
    expect(screen.getByRole('button', { name: MORE })).toHaveAttribute('aria-expanded', 'true');
  });

  it('no celular dá para escolher o microfone', async () => {
    renderPhone();
    const sheet = await openOptions();

    const mics = within(sheet).getByRole('radiogroup', { name: 'Microfone' });
    expect(within(mics).getByRole('radio', { name: 'Microfone do aparelho' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await userEvent.click(within(mics).getByRole('radio', { name: 'AirPods Pro' }));

    expect(setDevice).toHaveBeenCalledWith('audioinput', 'audioinput-2');
  });

  it('mostra o nível do microfone junto da lista', async () => {
    renderPhone();
    const sheet = await openOptions();
    expect(within(sheet).getByRole('meter', { name: 'Nível do microfone' })).toBeInTheDocument();
  });

  it('com câmera frontal e traseira, a escolha é Frontal ou Traseira', async () => {
    renderPhone();
    const sheet = await openOptions();

    const front = within(sheet).getByRole('button', { name: 'Frontal' });
    const back = within(sheet).getByRole('button', { name: 'Traseira' });
    expect(front).toHaveAttribute('aria-pressed', 'true');
    expect(back).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(back);

    expect(restartTrack).toHaveBeenCalledWith({ facingMode: 'environment' });
    expect(await screen.findByText('Usando a câmera traseira')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Traseira' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('com a câmera desligada a escolha de lado espera ela ligar', async () => {
    state.cam = false;
    renderPhone();
    const sheet = await openOptions();

    expect(within(sheet).getByRole('button', { name: 'Traseira' })).toBeDisabled();
    expect(within(sheet).getByText('Ligue a câmera para trocar')).toBeInTheDocument();
  });

  it('no celular dá para escolher a câmera da lista quando ela não é frontal nem traseira', async () => {
    state.devices.videoinput = devices('videoinput', 'Logitech C920', 'OBS Virtual Camera');
    renderPhone();
    const sheet = await openOptions();

    const cams = within(sheet).getByRole('radiogroup', { name: 'Câmera' });
    await userEvent.click(within(cams).getByRole('radio', { name: 'OBS Virtual Camera' }));

    expect(setDevice).toHaveBeenCalledWith('videoinput', 'videoinput-2');
    expect(within(sheet).queryByRole('button', { name: 'Traseira' })).not.toBeInTheDocument();
  });

  it('sem saídas listadas — o iPhone não lista — não há seção de saída de som', async () => {
    renderPhone();
    const sheet = await openOptions();
    expect(
      within(sheet).queryByRole('radiogroup', { name: 'Saída de som' }),
    ).not.toBeInTheDocument();
  });

  it('com saídas listadas dá para escolher onde sai o som', async () => {
    state.devices.audiooutput = devices('audiooutput', 'Alto-falante', 'AirPods Pro');
    renderPhone();
    const sheet = await openOptions();

    const outputs = within(sheet).getByRole('radiogroup', { name: 'Saída de som' });
    await userEvent.click(within(outputs).getByRole('radio', { name: 'AirPods Pro' }));

    expect(setDevice).toHaveBeenCalledWith('audiooutput', 'audiooutput-2');
  });

  it('o foco vai para o painel ao abrir e volta ao botão ao fechar', async () => {
    renderPhone();
    const sheet = await openOptions();
    expect(sheet).toHaveFocus();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: MORE })).toHaveFocus();
  });

  it('aberto pelo botão de som, devolve o foco a ele', async () => {
    renderPhone();
    await userEvent.click(
      screen.getByRole('button', { name: 'Escolher microfone e saída de som' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Fechar opções' }));

    expect(screen.getByRole('button', { name: 'Escolher microfone e saída de som' })).toHaveFocus();
  });

  it('fecha ao tocar no fundo escurecido', async () => {
    renderPhone();
    await openOptions();
    await userEvent.click(screen.getByTestId('fundo-do-painel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Layout mostra o atual e abre as opções', async () => {
    const { onLayoutChange } = renderPhone({ layout: 'auto' });
    const sheet = await openOptions();

    await userEvent.click(within(sheet).getByRole('button', { name: 'Layout, Automático' }));
    const layouts = screen.getByRole('radiogroup', { name: 'Layout' });
    await userEvent.click(within(layouts).getByRole('radio', { name: 'Mosaico' }));

    expect(onLayoutChange).toHaveBeenCalledWith('grid');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('das opções de layout dá para voltar', async () => {
    renderPhone();
    const sheet = await openOptions();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Layout, Automático' }));
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(screen.getByRole('dialog', { name: 'Áudio e vídeo' })).toHaveFocus();
  });

  it('Pessoas abre o painel de pessoas', async () => {
    const { onOpenPeople } = renderPhone();
    const sheet = await openOptions();

    await userEvent.click(within(sheet).getByRole('button', { name: 'Pessoas, 3' }));

    expect(onOpenPeople).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sem getDisplayMedia não há como apresentar', async () => {
    renderPhone();
    const sheet = await openOptions();
    expect(within(sheet).queryByRole('button', { name: /presentar/ })).not.toBeInTheDocument();
  });

  it('onde o navegador captura a tela, o painel oferece apresentar', async () => {
    // Janela estreita de computador: cai no layout do celular, mas sabe apresentar.
    setMediaDevices({ getUserMedia: vi.fn(), getDisplayMedia: vi.fn() });
    renderPhone();
    const sheet = await openOptions();

    await userEvent.click(within(sheet).getByRole('button', { name: 'Apresentar agora' }));

    expect(setScreenShareEnabled).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ audio: false }),
    );
  });
});
