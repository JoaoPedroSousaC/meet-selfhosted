import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomEvent } from 'livekit-client';
import { useParticipantSounds } from './useParticipantSounds';

const listeners = new Map<string, () => void>();
const room = {
  state: 'connecting' as string,
  on: vi.fn((event: string, fn: () => void) => {
    listeners.set(event, fn);
    return room;
  }),
  off: vi.fn((event: string) => {
    listeners.delete(event);
    return room;
  }),
};

vi.mock('@livekit/components-react', () => ({
  useRoomContext: () => room,
}));

const playJoinSound = vi.fn();
const playLeaveSound = vi.fn();
vi.mock('./sounds', () => ({
  playJoinSound: () => playJoinSound(),
  playLeaveSound: () => playLeaveSound(),
}));

beforeEach(() => {
  room.state = 'connecting';
  listeners.clear();
  room.on.mockClear();
  room.off.mockClear();
  playJoinSound.mockReset();
  playLeaveSound.mockReset();
});

describe('useParticipantSounds', () => {
  it('toca a entrada quando alguém conecta', () => {
    renderHook(() => useParticipantSounds());
    listeners.get(RoomEvent.ParticipantConnected)?.();
    expect(playJoinSound).toHaveBeenCalledTimes(1);
    expect(playLeaveSound).not.toHaveBeenCalled();
  });

  it('toca a saída quando alguém desconecta', () => {
    renderHook(() => useParticipantSounds());
    listeners.get(RoomEvent.ParticipantDisconnected)?.();
    expect(playLeaveSound).toHaveBeenCalledTimes(1);
    expect(playJoinSound).not.toHaveBeenCalled();
  });

  it('toca a entrada quando você mesmo conecta', () => {
    // A confirmação de que você entrou de fato.
    renderHook(() => useParticipantSounds());
    expect(playJoinSound).not.toHaveBeenCalled();

    listeners.get(RoomEvent.Connected)?.();
    expect(playJoinSound).toHaveBeenCalledTimes(1);
  });

  it('toca a entrada mesmo se a conexão já estava pronta ao montar', () => {
    room.state = 'connected';
    renderHook(() => useParticipantSounds());
    expect(playJoinSound).toHaveBeenCalledTimes(1);
  });

  it('não repete o som da própria entrada', () => {
    room.state = 'connected';
    renderHook(() => useParticipantSounds());
    listeners.get(RoomEvent.Connected)?.();
    expect(playJoinSound).toHaveBeenCalledTimes(1);
  });

  it('não toca uma vez por pessoa que já estava na sala', () => {
    // Os eventos de participante são de mudança: quem já estava lá quando
    // você chegou não dispara nada.
    room.state = 'connected';
    renderHook(() => useParticipantSounds());
    expect(playJoinSound).toHaveBeenCalledTimes(1);
    expect(playLeaveSound).not.toHaveBeenCalled();
  });

  it('solta os ouvintes ao desmontar', () => {
    const { unmount } = renderHook(() => useParticipantSounds());
    unmount();
    expect(room.off).toHaveBeenCalledWith(RoomEvent.ParticipantConnected, expect.any(Function));
    expect(room.off).toHaveBeenCalledWith(RoomEvent.ParticipantDisconnected, expect.any(Function));
    expect(room.off).toHaveBeenCalledWith(RoomEvent.Connected, expect.any(Function));
  });
});
