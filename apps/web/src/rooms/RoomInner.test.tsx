import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomInner } from './RoomInner';

const setDevice = vi.fn();
type Kind = 'audioinput' | 'videoinput' | 'audiooutput';

const DEVICES: Record<Kind, MediaDeviceInfo[]> = {
  audioinput: [
    { deviceId: 'mic1', label: 'Microfone do aparelho', kind: 'audioinput' },
    { deviceId: 'mic2', label: 'AirPods Pro', kind: 'audioinput' },
  ] as MediaDeviceInfo[],
  videoinput: [
    { deviceId: 'cam1', label: 'Câmera frontal', kind: 'videoinput' },
    { deviceId: 'cam2', label: 'Câmera traseira', kind: 'videoinput' },
  ] as MediaDeviceInfo[],
  audiooutput: [],
};

const people = [
  { identity: 'eu', name: 'Eu', isLocal: true, isMicrophoneEnabled: true },
  { identity: 'ana', name: 'Ana', isLocal: false, isMicrophoneEnabled: true },
];

vi.mock('@livekit/components-react', () => ({
  useChat: () => ({ chatMessages: [], send: vi.fn(), isSending: false }),
  useParticipants: () => people,
  useLocalParticipant: () => ({
    isMicrophoneEnabled: true,
    isCameraEnabled: true,
    isScreenShareEnabled: false,
    localParticipant: {
      setMicrophoneEnabled: vi.fn(),
      setCameraEnabled: vi.fn(),
      setScreenShareEnabled: vi.fn(),
      getTrackPublication: () => undefined,
    },
  }),
  useMediaDeviceSelect: ({ kind }: { kind: Kind }) => ({
    devices: DEVICES[kind],
    activeDeviceId: '',
    setActiveMediaDevice: (id: string) => setDevice(kind, id),
  }),
  useMultibandTrackVolume: () => [0],
  useRoomContext: () => ({ disconnect: vi.fn() }),
}));

// A grade tem testes próprios; aqui interessa o que fica em volta dela.
vi.mock('./VideoGrid', () => ({ VideoGrid: () => <div>grade de vídeo</div> }));
vi.mock('./SpeakingIndicator', () => ({ SpeakingIndicator: () => null }));
vi.mock('./ConnectionIndicator', () => ({ ConnectionIndicator: () => null }));
vi.mock('./useParticipantSounds', () => ({ useParticipantSounds: () => undefined }));
vi.mock('../telemetry/useTelemetry', () => ({ useTelemetry: () => undefined }));

/** A largura da tela, do jeito que o navegador responde ao (min-width) do sm. */
function screenIs(kind: 'phone' | 'desktop'): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query,
    matches: kind === 'desktop',
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function renderRoom(): void {
  render(<RoomInner slug="abc-defg-hij" onLeave={vi.fn()} joinStartedAt={null} />);
}

const MORE = 'Mais opções: aparelhos, layout e pessoas';

beforeEach(() => {
  setDevice.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RoomInner no celular', () => {
  beforeEach(() => screenIs('phone'));

  it('usa a barra do celular, sem as setinhas do navegador', () => {
    renderRoom();
    expect(screen.getByRole('button', { name: MORE })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Escolher câmera' })).not.toBeInTheDocument();
  });

  it('dá para trocar microfone e câmera — antes as setinhas sumiam abaixo do sm', async () => {
    renderRoom();
    await userEvent.click(screen.getByRole('button', { name: MORE }));
    const sheet = screen.getByRole('dialog', { name: 'Áudio e vídeo' });

    await userEvent.click(within(sheet).getByRole('radio', { name: 'AirPods Pro' }));
    expect(setDevice).toHaveBeenCalledWith('audioinput', 'mic2');
    expect(within(sheet).getByRole('button', { name: 'Traseira' })).toBeInTheDocument();
  });

  it('o topo conta as pessoas da sala', () => {
    renderRoom();
    expect(screen.getByText(/^2 pessoas ·/)).toBeInTheDocument();
  });

  it('o chat cobre a tela inteira', async () => {
    renderRoom();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir chat' }));

    const panel = screen.getByTestId('painel-lateral');
    expect(panel).toHaveClass('fixed', 'inset-0');
    expect(within(panel).getByLabelText('Mensagem')).toBeInTheDocument();
  });

  it('Pessoas, no painel de opções, abre a lista de pessoas em tela cheia', async () => {
    renderRoom();
    await userEvent.click(screen.getByRole('button', { name: MORE }));
    await userEvent.click(screen.getByRole('button', { name: 'Pessoas, 2' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const panel = screen.getByTestId('painel-lateral');
    expect(panel).toHaveClass('fixed', 'inset-0');
    expect(within(panel).getByRole('button', { name: 'Fechar pessoas' })).toBeInTheDocument();
  });
});

describe('RoomInner no navegador', () => {
  beforeEach(() => screenIs('desktop'));

  it('usa a barra do navegador, com as setinhas de aparelho', () => {
    renderRoom();
    expect(
      screen.getByRole('button', { name: 'Escolher microfone e saída de som' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escolher câmera' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: MORE })).not.toBeInTheDocument();
  });

  it('conta as pessoas no botão de pessoas', () => {
    renderRoom();
    expect(screen.getByRole('button', { name: 'Abrir pessoas, 2 na reunião' })).toBeInTheDocument();
  });

  it('o painel lateral divide a tela com o vídeo em vez de cobri-la', async () => {
    renderRoom();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir chat' }));

    const panel = screen.getByTestId('painel-lateral');
    expect(panel).not.toHaveClass('fixed');
    expect(panel).toHaveClass('lg:static');
  });
});
