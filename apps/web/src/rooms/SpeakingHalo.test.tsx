import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Participant } from 'livekit-client';
import { SpeakingHalo } from './SpeakingHalo';

const state = { volume: 0, hasTrack: true };

vi.mock('@livekit/components-react', () => ({
  useMultibandTrackVolume: () => [state.volume],
}));

function participant(): Participant {
  return {
    name: 'Ana',
    identity: 'u1',
    getTrackPublication: () => (state.hasTrack ? { audioTrack: {} } : undefined),
  } as unknown as Participant;
}

function escala(): number {
  return Number(screen.getByTestId('speaking-halo').style.getPropertyValue('--halo'));
}

beforeEach(() => {
  state.volume = 0;
  state.hasTrack = true;
});

describe('SpeakingHalo', () => {
  it('não desenha nada em silêncio', () => {
    render(<SpeakingHalo participant={participant()} />);
    expect(screen.queryByTestId('speaking-halo')).not.toBeInTheDocument();
  });

  it('num volume de fala normal o anel passa bem do avatar', () => {
    // 0.2 é fala de conversa, não grito: é aí que o halo precisa aparecer, e
    // uma escala de 1.1 seria um anel de quatro pixels atrás do avatar.
    state.volume = 0.2;
    render(<SpeakingHalo participant={participant()} />);

    expect(escala()).toBeGreaterThanOrEqual(1.2);
  });

  it('cresce mais quando a voz sobe', () => {
    state.volume = 0.2;
    const { unmount } = render(<SpeakingHalo participant={participant()} />);
    const baixo = escala();
    unmount();

    state.volume = 0.9;
    render(<SpeakingHalo participant={participant()} />);

    expect(escala()).toBeGreaterThan(baixo);
  });

  it('fica translúcido no começo da fala e opaco no volume cheio', () => {
    state.volume = 0.06;
    const { unmount } = render(<SpeakingHalo participant={participant()} />);
    const fraco = Number(screen.getByTestId('speaking-halo').style.opacity);
    unmount();

    state.volume = 0.9;
    render(<SpeakingHalo participant={participant()} />);

    expect(fraco).toBeLessThan(0.5);
    expect(Number(screen.getByTestId('speaking-halo').style.opacity)).toBe(1);
  });

  it('contorna o avatar com o anel branco enquanto a pessoa fala', () => {
    state.volume = 0.2;
    render(<SpeakingHalo participant={participant()} />);

    expect(screen.getByTestId('speaking-ring')).toBeInTheDocument();
  });

  it('em silêncio não há anel nenhum', () => {
    render(<SpeakingHalo participant={participant()} />);

    expect(screen.queryByTestId('speaking-ring')).not.toBeInTheDocument();
  });

  it('ignora o ruído de fundo', () => {
    // Um sopro de nada não deve fazer o halo tremer o tempo todo.
    state.volume = 0.02;
    render(<SpeakingHalo participant={participant()} />);

    expect(screen.queryByTestId('speaking-halo')).not.toBeInTheDocument();
  });

  it('não quebra com quem não publicou microfone', () => {
    state.hasTrack = false;
    state.volume = 0.5;
    render(<SpeakingHalo participant={participant()} />);

    expect(screen.getByTestId('speaking-halo')).toBeInTheDocument();
  });
});
