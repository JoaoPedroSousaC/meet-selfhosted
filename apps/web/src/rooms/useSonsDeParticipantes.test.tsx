import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomEvent } from 'livekit-client';
import { useSonsDeParticipantes } from './useSonsDeParticipantes';

const ouvintes = new Map<string, () => void>();
const sala = {
  on: vi.fn((evento: string, fn: () => void) => {
    ouvintes.set(evento, fn);
    return sala;
  }),
  off: vi.fn((evento: string) => {
    ouvintes.delete(evento);
    return sala;
  }),
};

vi.mock('@livekit/components-react', () => ({
  useRoomContext: () => sala,
}));

const tocarEntrada = vi.fn();
const tocarSaida = vi.fn();
vi.mock('./sons', () => ({
  tocarEntrada: () => tocarEntrada(),
  tocarSaida: () => tocarSaida(),
}));

beforeEach(() => {
  ouvintes.clear();
  sala.on.mockClear();
  sala.off.mockClear();
  tocarEntrada.mockReset();
  tocarSaida.mockReset();
});

describe('useSonsDeParticipantes', () => {
  it('toca a entrada quando alguém conecta', () => {
    renderHook(() => useSonsDeParticipantes());
    ouvintes.get(RoomEvent.ParticipantConnected)?.();
    expect(tocarEntrada).toHaveBeenCalledTimes(1);
    expect(tocarSaida).not.toHaveBeenCalled();
  });

  it('toca a saída quando alguém desconecta', () => {
    renderHook(() => useSonsDeParticipantes());
    ouvintes.get(RoomEvent.ParticipantDisconnected)?.();
    expect(tocarSaida).toHaveBeenCalledTimes(1);
    expect(tocarEntrada).not.toHaveBeenCalled();
  });

  it('não toca nada só por entrar numa sala que já tem gente', () => {
    // Os eventos são de mudança: quem já estava lá não dispara nada.
    renderHook(() => useSonsDeParticipantes());
    expect(tocarEntrada).not.toHaveBeenCalled();
    expect(tocarSaida).not.toHaveBeenCalled();
  });

  it('solta os ouvintes ao desmontar', () => {
    const { unmount } = renderHook(() => useSonsDeParticipantes());
    unmount();
    expect(sala.off).toHaveBeenCalledWith(RoomEvent.ParticipantConnected, expect.any(Function));
    expect(sala.off).toHaveBeenCalledWith(RoomEvent.ParticipantDisconnected, expect.any(Function));
  });
});
