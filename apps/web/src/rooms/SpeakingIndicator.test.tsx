import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Participant } from 'livekit-client';
import { SpeakingIndicator } from './SpeakingIndicator';

const state = { speaking: false };

vi.mock('@livekit/components-react', () => ({
  useIsSpeaking: () => state.speaking,
}));

const someone = { identity: 'u1', name: 'Ana' } as Participant;

beforeEach(() => {
  state.speaking = false;
});

describe('SpeakingIndicator', () => {
  it('não aparece em silêncio', () => {
    const { container } = render(<SpeakingIndicator participant={someone} name="Ana" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('aparece quando a pessoa fala', () => {
    state.speaking = true;
    render(<SpeakingIndicator participant={someone} name="Ana" />);
    expect(screen.getByLabelText('Ana está falando')).toBeInTheDocument();
  });
});
