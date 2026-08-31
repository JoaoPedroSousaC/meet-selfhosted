import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModoObservacao } from './ModoObservacao';

vi.mock('@livekit/components-react', () => ({
  LiveKitRoom: ({ children, token, audio, video }: {
    children: ReactNode;
    token: string;
    audio: boolean;
    video: boolean;
  }) => (
    <div data-testid="livekit-room" data-token={token} data-audio={String(audio)} data-video={String(video)}>
      {children}
    </div>
  ),
  RoomAudioRenderer: () => null,
  useTracks: () => [],
  isTrackReference: () => true,
  useIsSpeaking: () => false,
  useLocalParticipant: () => ({ localParticipant: { identity: 'observer:u1', name: 'Fiscal' } }),
}));

function renderizar(): void {
  render(
    <MemoryRouter initialEntries={['/observar/abc-defg-hij']}>
      <Routes>
        <Route path="/observar/:slug" element={<ModoObservacao />} />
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

describe('ModoObservacao', () => {
  it('conecta com o token de observação e sem publicar mídia', async () => {
    renderizar();
    const sala = await screen.findByTestId('livekit-room');
    expect(sala).toHaveAttribute('data-token', 'jwt-de-observador');
    // Não publica nada: entra só para assistir.
    expect(sala).toHaveAttribute('data-audio', 'false');
    expect(sala).toHaveAttribute('data-video', 'false');
  });

  it('mostra ao próprio admin que ele está invisível', async () => {
    // Sinal para o operador, não aviso aos participantes: eles não veem isto.
    renderizar();
    expect(await screen.findByText(/Modo invisível/)).toBeInTheDocument();
  });

  it('pede o token de observação, não o de participante', async () => {
    renderizar();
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
    renderizar();
    expect(await screen.findByText('Permissão insuficiente')).toBeInTheDocument();
  });
});
