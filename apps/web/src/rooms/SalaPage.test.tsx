import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SalaPage } from './SalaPage';

// A conexão real com o SFU é coberta pelo E2E; aqui verificamos o fluxo:
// pré-sala -> pedir token -> montar a sala.
vi.mock('@livekit/components-react', () => ({
  LiveKitRoom: ({ children, token }: { children: ReactNode; token: string }) => (
    <div data-testid="livekit-room" data-token={token}>
      {children}
    </div>
  ),
  RoomAudioRenderer: () => null,
  useTracks: () => [],
  VideoTrack: () => null,
  // A BarraDeControles vive dentro da sala e consome estes.
  useLocalParticipant: () => ({
    isMicrophoneEnabled: true,
    isCameraEnabled: true,
    isScreenShareEnabled: false,
    localParticipant: {
      setMicrophoneEnabled: vi.fn(),
      setCameraEnabled: vi.fn(),
      setScreenShareEnabled: vi.fn(),
      setAttributes: vi.fn(),
      attributes: {},
    },
  }),
  useRoomContext: () => ({ disconnect: vi.fn() }),
  useChat: () => ({ chatMessages: [], send: vi.fn(), isSending: false }),
  useDataChannel: () => ({ send: vi.fn() }),
}));

function renderizar(): void {
  render(
    <MemoryRouter initialEntries={['/sala/abc-defg-hij']}>
      <Routes>
        <Route path="/sala/:slug" element={<SalaPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockRejectedValue(new Error('sem permissao')),
      enumerateDevices: vi.fn().mockResolvedValue([]),
    },
  });
});

describe('SalaPage', () => {
  it('mostra erro quando a sala não existe', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: () => Promise.resolve({ message: 'Sala não encontrada' }),
      }),
    );

    renderizar();
    (await screen.findByRole('button', { name: 'Entrar só para assistir' })).click();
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

    renderizar();
    (await screen.findByRole('button', { name: 'Entrar só para assistir' })).click();

    const sala = await screen.findByTestId('livekit-room');
    expect(sala).toHaveAttribute('data-token', 'jwt-do-livekit');
    vi.unstubAllGlobals();
  });
});
