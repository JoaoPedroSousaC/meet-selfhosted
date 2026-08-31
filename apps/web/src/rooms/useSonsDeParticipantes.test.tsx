import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomEvent } from 'livekit-client';
import { useSonsDeParticipantes } from './useSonsDeParticipantes';

const ouvintes = new Map<string, () => void>();
const sala = {
  state: 'connecting' as string,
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
  sala.state = 'connecting';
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

  it('toca a entrada quando você mesmo conecta', () => {
    // A confirmação de que você entrou de fato.
    renderHook(() => useSonsDeParticipantes());
    expect(tocarEntrada).not.toHaveBeenCalled();

    ouvintes.get(RoomEvent.Connected)?.();
    expect(tocarEntrada).toHaveBeenCalledTimes(1);
  });

  it('toca a entrada mesmo se a conexão já estava pronta ao montar', () => {
    // Corrida real: o LiveKit pode conectar antes do componente montar, e o
    // evento Connected já teria passado.
    sala.state = 'connected';
    renderHook(() => useSonsDeParticipantes());
    expect(tocarEntrada).toHaveBeenCalledTimes(1);
  });

  it('não repete o som da própria entrada', () => {
    sala.state = 'connected';
    renderHook(() => useSonsDeParticipantes());
    ouvintes.get(RoomEvent.Connected)?.();
    expect(tocarEntrada).toHaveBeenCalledTimes(1);
  });

  it('não toca uma vez por pessoa que já estava na sala', () => {
    // Os eventos de participante são de mudança: quem já estava lá quando
    // você chegou não dispara nada.
    sala.state = 'connected';
    renderHook(() => useSonsDeParticipantes());
    expect(tocarEntrada).toHaveBeenCalledTimes(1);
    expect(tocarSaida).not.toHaveBeenCalled();
  });

  it('solta os ouvintes ao desmontar', () => {
    const { unmount } = renderHook(() => useSonsDeParticipantes());
    unmount();
    expect(sala.off).toHaveBeenCalledWith(RoomEvent.ParticipantConnected, expect.any(Function));
    expect(sala.off).toHaveBeenCalledWith(RoomEvent.ParticipantDisconnected, expect.any(Function));
    expect(sala.off).toHaveBeenCalledWith(RoomEvent.Connected, expect.any(Function));
  });
});
