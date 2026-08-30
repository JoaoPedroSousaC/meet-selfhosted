import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectionQuality, type Participant } from 'livekit-client';
import { IndicadorDeConexao } from './IndicadorDeConexao';

const estado = { qualidade: ConnectionQuality.Excellent };

vi.mock('@livekit/components-react', () => ({
  useConnectionQualityIndicator: () => ({ quality: estado.qualidade }),
}));

const alguem = { identity: 'u1', name: 'Ana' } as Participant;

beforeEach(() => {
  estado.qualidade = ConnectionQuality.Excellent;
});

describe('IndicadorDeConexao', () => {
  it('não aparece quando a conexão está excelente', () => {
    // Mostrar "tudo bem" o tempo todo em cada tile seria só ruído.
    const { container } = render(<IndicadorDeConexao participant={alguem} nome="Ana" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('não aparece quando a conexão está boa', () => {
    estado.qualidade = ConnectionQuality.Good;
    const { container } = render(<IndicadorDeConexao participant={alguem} nome="Ana" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('avisa quando a conexão está ruim', () => {
    estado.qualidade = ConnectionQuality.Poor;
    render(<IndicadorDeConexao participant={alguem} nome="Ana" />);
    expect(screen.getByLabelText('Ana: conexão instável')).toBeInTheDocument();
  });

  it('avisa quando a conexão caiu', () => {
    estado.qualidade = ConnectionQuality.Lost;
    render(<IndicadorDeConexao participant={alguem} nome="Ana" />);
    expect(screen.getByLabelText('Ana: sem conexão')).toBeInTheDocument();
  });

  it('mostra sempre quando pedido, mesmo com conexão boa', () => {
    // Na lista de pessoas o status aparece sempre, não só quando degrada.
    estado.qualidade = ConnectionQuality.Excellent;
    render(<IndicadorDeConexao participant={alguem} nome="Ana" sempre />);
    expect(screen.getByLabelText('Ana: conexão boa')).toBeInTheDocument();
  });
});
