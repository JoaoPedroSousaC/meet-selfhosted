import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Participant } from 'livekit-client';
import { IndicadorDeFala } from './IndicadorDeFala';

const estado = { falando: false };

vi.mock('@livekit/components-react', () => ({
  useIsSpeaking: () => estado.falando,
}));

const alguem = { identity: 'u1', name: 'Ana' } as Participant;

beforeEach(() => {
  estado.falando = false;
});

describe('IndicadorDeFala', () => {
  it('não aparece em silêncio', () => {
    const { container } = render(<IndicadorDeFala participant={alguem} nome="Ana" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('aparece quando a pessoa fala', () => {
    estado.falando = true;
    render(<IndicadorDeFala participant={alguem} nome="Ana" />);
    expect(screen.getByLabelText('Ana está falando')).toBeInTheDocument();
  });
});
