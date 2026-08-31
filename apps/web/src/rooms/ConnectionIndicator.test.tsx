import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectionQuality, type Participant } from 'livekit-client';
import { ConnectionIndicator } from './ConnectionIndicator';

const state = { quality: ConnectionQuality.Excellent };

vi.mock('@livekit/components-react', () => ({
  useConnectionQualityIndicator: () => ({ quality: state.quality }),
}));

const someone = { identity: 'u1', name: 'Ana' } as Participant;

beforeEach(() => {
  state.quality = ConnectionQuality.Excellent;
});

describe('ConnectionIndicator', () => {
  it('não aparece quando a conexão está excelente', () => {
    // Mostrar "tudo bem" o tempo todo em cada tile seria só ruído.
    const { container } = render(<ConnectionIndicator participant={someone} name="Ana" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('não aparece quando a conexão está boa', () => {
    state.quality = ConnectionQuality.Good;
    const { container } = render(<ConnectionIndicator participant={someone} name="Ana" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('avisa quando a conexão está ruim', () => {
    state.quality = ConnectionQuality.Poor;
    render(<ConnectionIndicator participant={someone} name="Ana" />);
    expect(screen.getByLabelText('Ana: conexão instável')).toBeInTheDocument();
  });

  it('avisa quando a conexão caiu', () => {
    state.quality = ConnectionQuality.Lost;
    render(<ConnectionIndicator participant={someone} name="Ana" />);
    expect(screen.getByLabelText('Ana: sem conexão')).toBeInTheDocument();
  });

  it('mostra sempre quando pedido, mesmo com conexão boa', () => {
    state.quality = ConnectionQuality.Excellent;
    render(<ConnectionIndicator participant={someone} name="Ana" always />);
    expect(screen.getByLabelText('Ana: conexão boa')).toBeInTheDocument();
  });
});
