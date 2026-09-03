import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ObservationMode } from './ObservationMode';

vi.mock('@livekit/components-react', () => ({
  LiveKitRoom: ({
    children,
    token,
    audio,
    video,
  }: {
    children: ReactNode;
    token: string;
    audio: boolean;
    video: boolean;
  }) => (
    <div
      data-testid="livekit-room"
      data-token={token}
      data-audio={String(audio)}
      data-video={String(video)}
    >
      {children}
    </div>
  ),
  RoomAudioRenderer: () => null,
  useTracks: () => [],
  useParticipants: () => [],
  isTrackReference: () => true,
  useIsSpeaking: () => false,
  useLocalParticipant: () => ({
    localParticipant: {
      identity: 'observer:u1',
      name: 'Fiscal',
      getTrackPublication: () => undefined,
    },
  }),
  // O halo de fala mede o volume; nestes testes ninguém fala.
  useMultibandTrackVolume: () => [0],
}));

function renderComponent(): void {
  render(
    <MemoryRouter initialEntries={['/observar/abc-defg-hij']}>
      <Routes>
        <Route path="/observar/:slug" element={<ObservationMode />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ token: 'jwt-de-observador', wsUrl: 'ws://localhost:7880' }),
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe('ObservationMode', () => {
  it('conecta com o token de observação e sem publicar mídia', async () => {
    renderComponent();
    const room = await screen.findByTestId('livekit-room');
    expect(room).toHaveAttribute('data-token', 'jwt-de-observador');
    expect(room).toHaveAttribute('data-audio', 'false');
    expect(room).toHaveAttribute('data-video', 'false');
  });

  it('mostra ao próprio admin que ele está invisível', async () => {
    // Sinal para o operador, não aviso aos participantes: eles não veem isto.
    renderComponent();
    expect(await screen.findByText(/Modo invisível/)).toBeInTheDocument();
  });

  it('pede o token de observação, não o de participante', async () => {
    renderComponent();
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        '/api/rooms/abc-defg-hij/watch-token',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('mostra o erro quando não pode observar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: () => Promise.resolve({ message: 'Permissão insuficiente' }),
      }),
    );
    renderComponent();
    expect(await screen.findByText('Permissão insuficiente')).toBeInTheDocument();
  });
});
