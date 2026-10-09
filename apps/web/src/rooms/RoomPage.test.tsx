import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomPage } from './RoomPage';

type RoomProps = { onError?: (error: Error) => void; onConnected?: () => void };

// As props da última sala montada: é por elas que o teste simula o LiveKit
// conectando ou falhando.
const lastRoom = vi.hoisted(() => ({ props: null as RoomProps | null }));

// A conexão real com o SFU é coberta pelo E2E; aqui verificamos o fluxo:
// pré-sala -> pedir token -> montar a sala.
vi.mock('@livekit/components-react', () => ({
  LiveKitRoom: ({
    children,
    token,
    ...props
  }: { children: ReactNode; token: string } & RoomProps) => {
    lastRoom.props = props;
    return (
      <div data-testid="livekit-room" data-token={token}>
        {children}
      </div>
    );
  },
  RoomAudioRenderer: () => null,
  useTracks: () => [],
  useIsSpeaking: () => false,
  // O halo de fala mede o volume; nestes testes ninguém fala.
  useMultibandTrackVolume: () => [0],
  isTrackReference: () => true,
  useParticipants: () => [],
  useConnectionQualityIndicator: () => ({ quality: 'excellent' }),
  VideoTrack: () => null,
  // A ControlBar vive dentro da sala e consome estes.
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
  useMediaDeviceSelect: () => ({
    devices: [],
    activeDeviceId: '',
    setActiveMediaDevice: vi.fn(),
  }),
  useRoomContext: () => ({ disconnect: vi.fn(), on: vi.fn(), off: vi.fn() }),
  useChat: () => ({ chatMessages: [], send: vi.fn(), isSending: false }),
}));

const sessao = { user: null as { id: string; name: string } | null, loading: false };

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => sessao,
}));

function renderComponent(): void {
  render(
    <MemoryRouter initialEntries={['/sala/abc-defg-hij']}>
      <Routes>
        <Route path="/sala/:slug" element={<RoomPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessao.user = { id: 'u1', name: 'Ana' };
  sessao.loading = false;
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockRejectedValue(new Error('sem permissao')),
      enumerateDevices: vi.fn().mockResolvedValue([]),
    },
  });
});

describe('RoomPage', () => {
  it('mostra erro quando a sala não existe', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: () => Promise.resolve({ message: 'Sala não encontrada' }),
      }),
    );

    renderComponent();
    (await screen.findByRole('button', { name: 'Entrar na sala' })).click();
    expect(await screen.findByText(/Sala não encontrada/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('conecta ao LiveKit com o token recebido', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ token: 'jwt-do-livekit', wsUrl: 'ws://localhost:7880' }),
      }),
    );

    renderComponent();
    (await screen.findByRole('button', { name: 'Entrar na sala' })).click();

    const room = await screen.findByTestId('livekit-room');
    expect(room).toHaveAttribute('data-token', 'jwt-do-livekit');
    vi.unstubAllGlobals();
  });

  it('pede o nome quando não há sessão', async () => {
    // Entrada por link: sem conta, o primeiro passo é dizer quem é.
    sessao.user = null;
    renderComponent();
    expect(await screen.findByLabelText('Seu nome')).toBeInTheDocument();
  });

  it('convidado segue para a pré-sala depois de informar o nome', async () => {
    sessao.user = null;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ token: 'jwt-de-convidado', wsUrl: 'ws://localhost:7880' }),
      }),
    );
    renderComponent();

    const field = await screen.findByLabelText('Seu nome');
    await userEvent.type(field, 'Visitante');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('button', { name: 'Entrar na sala' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('convidado vê o erro na hora quando a sala não existe', async () => {
    // Sem isto, a pessoa só descobriria depois de configurar câmera e microfone.
    sessao.user = null;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: () => Promise.resolve({ message: 'Sala não encontrada' }),
      }),
    );
    renderComponent();

    await userEvent.type(await screen.findByLabelText('Seu nome'), 'Visitante');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Sala não encontrada')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  describe('quando a conexão com a reunião falha', () => {
    function stubFetch(): ReturnType<typeof vi.fn> {
      const fetchMock = vi.fn().mockImplementation((url: string) =>
        Promise.resolve(
          url.includes('join-failure')
            ? { ok: true, status: 204, json: () => Promise.resolve(null) }
            : {
                ok: true,
                status: 200,
                json: () =>
                  Promise.resolve({
                    token: 'jwt-do-livekit',
                    wsUrl: 'ws://localhost:7880',
                    telemetryToken: 'tok-telemetria',
                  }),
              },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    }

    function connectionError(): Error {
      return Object.assign(new Error('could not establish signal connection'), {
        name: 'ConnectionError',
        reasonName: 'ServerUnreachable',
      });
    }

    it('explica, relata a tentativa e deixa tentar de novo', async () => {
      const fetchMock = stubFetch();
      renderComponent();
      (await screen.findByRole('button', { name: 'Entrar na sala' })).click();
      await screen.findByTestId('livekit-room');

      act(() => lastRoom.props?.onError?.(connectionError()));

      expect(await screen.findByText('Não foi possível conectar à reunião')).toBeInTheDocument();
      const report = fetchMock.mock.calls.find(([url]) => String(url).includes('join-failure'));
      expect(report?.[0]).toBe('/api/telemetry/join-failure');
      expect(JSON.parse((report?.[1] as RequestInit).body as string)).toMatchObject({
        reason: 'ServerUnreachable',
      });

      await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
      expect(await screen.findByTestId('livekit-room')).toBeInTheDocument();
      vi.unstubAllGlobals();
    });

    it('erro depois de conectar não é falha de entrada', async () => {
      // O LiveKit usa o mesmo onError quando falha publicar o microfone.
      const fetchMock = stubFetch();
      renderComponent();
      (await screen.findByRole('button', { name: 'Entrar na sala' })).click();
      await screen.findByTestId('livekit-room');

      act(() => {
        lastRoom.props?.onConnected?.();
        lastRoom.props?.onError?.(new Error('NotAllowedError'));
      });

      expect(screen.queryByText('Não foi possível conectar à reunião')).not.toBeInTheDocument();
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('join-failure'))).toBe(false);
      vi.unstubAllGlobals();
    });
  });
});
